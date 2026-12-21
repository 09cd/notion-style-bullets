const { Plugin, editorLivePreviewField } = require("obsidian");
const { EditorSelection, EditorState, Prec } = require("@codemirror/state");
const {
    foldEffect,
    foldService,
    foldedRanges,
    lineClassNodeProp,
    syntaxTree,
    unfoldEffect,
} = require("@codemirror/language");
const { Decoration, Direction, ViewPlugin, keymap } = require("@codemirror/view");

const collapsedOwner = Decoration.line({ attributes: { class: "notion-style-bullets-fold-owner" } });
const collapsedTail = Decoration.line({ attributes: { class: "notion-style-bullets-fold-tail" } });
const continuationOnly = Decoration.line({ attributes: { class: "notion-style-bullets-continuation-only" } });

function listDepth(tree, line) {
    let depth = 0;
    tree.iterate({
        from: line.from,
        to: line.to,
        enter({ type }) {
            const classes = type.prop(lineClassNodeProp);
            const match = classes?.match(/\bHyperMD-list-line-(\d+)\b/);
            if (match) {
                depth = Number(match[1]);
                if (classes.includes("HyperMD-list-line-nobullet")) depth *= -1;
            }
        },
    });
    return depth;
}

function continuationStart(state, line) {
    const indent = /^[\t ]+/.exec(line.text);
    return indent && listDepth(syntaxTree(state), line) < 0 ? line.from + indent[0].length : line.from;
}

const keepSelectionOutOfIndent = EditorState.transactionFilter.of(transaction => {
    const { startState: state, selection } = transaction;
    if (!selection || transaction.docChanged || !transaction.isUserEvent("select")
        || !state.field(editorLivePreviewField, false)) return transaction;

    function clamp(position) {
        return Math.max(position, continuationStart(state, state.doc.lineAt(position)));
    }

    const ranges = selection.ranges.map(range => {
        const anchor = clamp(range.anchor);
        const head = range.empty ? anchor : clamp(range.head);
        if (anchor === range.anchor && head === range.head) return range;
        if (anchor === head) return EditorSelection.cursor(head, 1, undefined, range.goalColumn);
        return EditorSelection.range(anchor, head, range.goalColumn);
    });

    if (ranges.every((range, index) => range === selection.ranges[index])) return transaction;
    return [transaction, { selection: EditorSelection.create(ranges, selection.mainIndex), sequential: true }];
});

function movePastContinuationIndent(view, left, extend) {
    const { state } = view;
    if (!state.field(editorLivePreviewField, false)) return false;

    const { doc, selection } = state;
    const backwards = selection.ranges.map(range => left === (view.textDirectionAt(range.head) === Direction.LTR));
    const previousEnds = selection.ranges.map((range, index) => {
        if (!backwards[index] || (!range.empty && !extend)) return;
        const line = doc.lineAt(range.head);
        if (line.number > 1 && range.head > line.from && range.head === continuationStart(state, line)) {
            return doc.line(line.number - 1).to;
        }
    });
    if (previousEnds.every(position => position === undefined)) return false;

    const ranges = selection.ranges.map((range, index) => {
        const cursor = previousEnds[index];
        if (cursor === undefined && (extend || range.empty)) {
            const moved = view.moveByChar(range, !backwards[index]);
            return extend ? EditorSelection.range(range.anchor, moved.head) : moved;
        }
        const head = cursor ?? (backwards[index] ? range.from : range.to);
        return extend ? EditorSelection.range(range.anchor, head) : EditorSelection.cursor(head);
    });
    view.dispatch({ selection: EditorSelection.create(ranges, selection.mainIndex), scrollIntoView: true, userEvent: "select" });
    return true;
}

function continuationFold(state, line) {
    const { doc } = state;
    if (line.number === doc.lines) return;

    const tree = syntaxTree(state);
    const depth = listDepth(tree, line);
    if (depth <= 0) return;

    let firstContinuation = doc.line(line.number + 1);
    while (!firstContinuation.text.trim() && firstContinuation.number < doc.lines) {
        firstContinuation = doc.line(firstContinuation.number + 1);
    }
    if (!firstContinuation.text.trim() || listDepth(tree, firstContinuation) >= 0) return;

    // Keep Obsidian's end of the fold and respect its list-folding setting.
    let original;
    for (const service of state.facet(foldService)) {
        if (service === foldListChildren) continue;
        original = service(state, line.from, line.to);
        if (original) break;
    }
    if (!original || original.from !== line.to || firstContinuation.to > original.to) return;

    let lastContinuation = firstContinuation;
    const lastLine = doc.lineAt(original.to).number;
    for (let number = firstContinuation.number + 1; number <= lastLine; number++) {
        const next = doc.line(number);
        if (!next.text.trim()) continue;
        const nextDepth = listDepth(tree, next);
        if (nextDepth > depth) return { tail: lastContinuation, range: { from: lastContinuation.to, to: original.to } };
        if (nextDepth >= 0) return;
        lastContinuation = next;
    }

    return { tail: lastContinuation };
}

function foldListChildren(state, from) {
    if (state.field(editorLivePreviewField, false)) {
        return continuationFold(state, state.doc.lineAt(from))?.range;
    }
}

const preventContinuationOnlyFolds = EditorState.transactionFilter.of(transaction => {
    const state = transaction.startState;
    if (transaction.docChanged || !transaction.effects.some(effect => effect.is(foldEffect))
        || !state.field(editorLivePreviewField, false)) return transaction;

    const effects = transaction.effects.filter(effect => {
        if (!effect.is(foldEffect)) return true;
        const fold = continuationFold(state, state.doc.lineAt(effect.value.from));
        return !fold || !!fold.range;
    });
    return effects.length === transaction.effects.length ? transaction : {
        effects,
        selection: transaction.selection,
        scrollIntoView: transaction.scrollIntoView,
    };
});

function foldAt(state, position) {
    let fold;
    foldedRanges(state).between(position, position, (from, to) => {
        if (from === position) fold = { from, to };
    });
    return fold;
}

class ContinuationFoldIndicators {
    constructor(view) {
        this.view = view;
        this.decorations = this.buildDecorations(view);
        this.click = event => {
            const indicator = event.target.closest?.(".notion-style-bullets-fold-owner .cm-fold-indicator");
            if (!indicator || event.button !== 0) return;

            const line = view.state.doc.lineAt(view.posAtDOM(indicator));
            const childRange = continuationFold(view.state, line)?.range;
            const fold = childRange && foldAt(view.state, childRange.from);
            if (!fold) return;

            event.preventDefault();
            event.stopImmediatePropagation();
            view.dispatch({ effects: unfoldEffect.of(fold) });
        };
        view.dom.addEventListener("click", this.click, true);
    }

    update(update) {
        if (update.docChanged || update.viewportChanged || syntaxTree(update.startState) !== syntaxTree(update.state)
            || foldedRanges(update.startState) !== foldedRanges(update.state)
            || update.startState.field(editorLivePreviewField, false) !== update.state.field(editorLivePreviewField, false)) {
            this.decorations = this.buildDecorations(update.view);
        }
    }

    destroy() {
        this.view.dom.removeEventListener("click", this.click, true);
    }

    buildDecorations(view) {
        const { state } = view;
        if (!state.field(editorLivePreviewField, false)) return Decoration.none;

        const decorations = [];
        for (const { from } of view.viewportLineBlocks) {
            const line = state.doc.lineAt(from);
            const fold = continuationFold(state, line);
            if (!fold) continue;
            if (!fold.range) {
                decorations.push(continuationOnly.range(line.from));
            } else if (foldAt(state, fold.range.from)) {
                decorations.push(collapsedOwner.range(line.from), collapsedTail.range(fold.tail.from));
            }
        }
        return Decoration.set(decorations, true);
    }
}

module.exports = class NotionStyleBullets extends Plugin {
    onload() {
        this.registerEditorExtension([
            Prec.high(foldService.of(foldListChildren)),
            preventContinuationOnlyFolds,
            keepSelectionOutOfIndent,
            Prec.high(keymap.of([
                { key: "ArrowLeft", run: view => movePastContinuationIndent(view, true, false), shift: view => movePastContinuationIndent(view, true, true) },
                { key: "ArrowRight", run: view => movePastContinuationIndent(view, false, false), shift: view => movePastContinuationIndent(view, false, true) },
            ])),
            ViewPlugin.fromClass(ContinuationFoldIndicators, { decorations: plugin => plugin.decorations }),
        ]);
    }
};
