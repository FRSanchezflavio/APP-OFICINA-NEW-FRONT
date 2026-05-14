import { Node, mergeAttributes } from '@tiptap/core';

export const PageBreak = Node.create({
    name: 'pageBreak',

    group: 'block',

    atom: true,

    selectable: true,

    draggable: false,

    parseHTML() {
        return [
            {
                tag: 'div.page-break',
            },
        ];
    },

    renderHTML({ HTMLAttributes }) {
        return ['div', mergeAttributes(HTMLAttributes, { 
            'class': 'page-break',
            'contenteditable': 'false',
            'data-page-break': 'true'
        }), ['span', { class: 'page-break-line' }], ['span', { class: 'page-break-text' }, 'Salto de página']];
    },

    addCommands() {
        return {
            setPageBreak: () => ({ chain }) => {
                return chain()
                    .insertContent({ type: this.name })
                    .run();
            },
        };
    },

    addKeyboardShortcuts() {
        return {
            'Mod-Enter': () => {
                return this.editor.commands.setPageBreak();
            },
        };
    },
});
