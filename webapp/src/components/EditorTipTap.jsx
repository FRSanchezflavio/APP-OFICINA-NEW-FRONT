import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextAlign from '@tiptap/extension-text-align';
import { TextStyle } from '@tiptap/extension-text-style';
import { Color } from '@tiptap/extension-color';
import { useState } from 'react';
import { 
    Bold, Italic, Underline as UnderlineIcon, List, ListOrdered, 
    AlignLeft, AlignCenter, AlignRight, AlignJustify, Undo, Redo,
    Highlighter, Type
} from 'lucide-react';
import './EditorTipTap.css';

const MenuBar = ({ editor }) => {
    const [showColorPicker, setShowColorPicker] = useState(false);
    const [showHighlighter, setShowHighlighter] = useState(false);

    if (!editor) {
        return null;
    }

    const colors = [
        '#000000', '#FF0000', '#00FF00', '#0000FF', '#FFFF00', 
        '#FF00FF', '#00FFFF', '#808080', '#800000', '#008000'
    ];

    return (
        <div className="tiptap-menu-bar">
            <div className="menu-group">
                <button
                    onClick={() => editor.chain().focus().toggleBold().run()}
                    className={editor.isActive('bold') ? 'is-active' : ''}
                    title="Negrita (Ctrl+B)"
                >
                    <Bold size={18} />
                </button>
                <button
                    onClick={() => editor.chain().focus().toggleItalic().run()}
                    className={editor.isActive('italic') ? 'is-active' : ''}
                    title="Cursiva (Ctrl+I)"
                >
                    <Italic size={18} />
                </button>
                <button
                    onClick={() => editor.chain().focus().toggleUnderline().run()}
                    className={editor.isActive('underline') ? 'is-active' : ''}
                    title="Subrayado (Ctrl+U)"
                >
                    <UnderlineIcon size={18} />
                </button>
            </div>

            <div className="menu-separator" />

            <div className="menu-group">
                <div className="color-picker-wrapper">
                    <button
                        onClick={() => setShowColorPicker(!showColorPicker)}
                        title="Color de texto"
                        className={showColorPicker ? 'is-active' : ''}
                    >
                        <Type size={18} />
                    </button>
                    {showColorPicker && (
                        <div className="color-picker-dropdown">
                            {colors.map(color => (
                                <button
                                    key={color}
                                    className="color-option"
                                    style={{ backgroundColor: color }}
                                    onClick={() => {
                                        editor.chain().focus().setColor(color).run();
                                        setShowColorPicker(false);
                                    }}
                                    title={color}
                                />
                            ))}
                        </div>
                    )}
                </div>
            </div>

            <div className="menu-separator" />

            <div className="menu-group">
                <button
                    onClick={() => editor.chain().focus().toggleBulletList().run()}
                    className={editor.isActive('bulletList') ? 'is-active' : ''}
                    title="Lista con viñetas"
                >
                    <List size={18} />
                </button>
                <button
                    onClick={() => editor.chain().focus().toggleOrderedList().run()}
                    className={editor.isActive('orderedList') ? 'is-active' : ''}
                    title="Lista numerada"
                >
                    <ListOrdered size={18} />
                </button>
            </div>

            <div className="menu-separator" />

            <div className="menu-group">
                <button
                    onClick={() => editor.chain().focus().setTextAlign('left').run()}
                    className={editor.isActive({ textAlign: 'left' }) ? 'is-active' : ''}
                    title="Alinear izquierda"
                >
                    <AlignLeft size={18} />
                </button>
                <button
                    onClick={() => editor.chain().focus().setTextAlign('center').run()}
                    className={editor.isActive({ textAlign: 'center' }) ? 'is-active' : ''}
                    title="Centrar"
                >
                    <AlignCenter size={18} />
                </button>
                <button
                    onClick={() => editor.chain().focus().setTextAlign('right').run()}
                    className={editor.isActive({ textAlign: 'right' }) ? 'is-active' : ''}
                    title="Alinear derecha"
                >
                    <AlignRight size={18} />
                </button>
                <button
                    onClick={() => editor.chain().focus().setTextAlign('justify').run()}
                    className={editor.isActive({ textAlign: 'justify' }) ? 'is-active' : ''}
                    title="Justificar"
                >
                    <AlignJustify size={18} />
                </button>
            </div>

            <div className="menu-separator" />

            <div className="menu-group">
                <button
                    onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
                    className={editor.isActive('heading', { level: 1 }) ? 'is-active' : ''}
                    title="Título 1"
                >
                    H1
                </button>
                <button
                    onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
                    className={editor.isActive('heading', { level: 2 }) ? 'is-active' : ''}
                    title="Título 2"
                >
                    H2
                </button>
                <button
                    onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
                    className={editor.isActive('heading', { level: 3 }) ? 'is-active' : ''}
                    title="Título 3"
                >
                    H3
                </button>
            </div>

            <div className="menu-separator" />

            <div className="menu-group">
                <button
                    onClick={() => editor.chain().focus().undo().run()}
                    disabled={!editor.can().undo()}
                    title="Deshacer (Ctrl+Z)"
                >
                    <Undo size={18} />
                </button>
                <button
                    onClick={() => editor.chain().focus().redo().run()}
                    disabled={!editor.can().redo()}
                    title="Rehacer (Ctrl+Y)"
                >
                    <Redo size={18} />
                </button>
            </div>
        </div>
    );
};

export default function EditorTipTap({ contenido, onChange, placeholder = 'Escribí aquí...' }) {
    const editor = useEditor({
        extensions: [
            StarterKit.configure({
                heading: {
                    levels: [1, 2, 3],
                },
            }),
            Underline,
            TextAlign.configure({
                types: ['heading', 'paragraph'],
            }),
            TextStyle,
            Color,
        ],
        content: contenido || '',
        onUpdate: ({ editor }) => {
            const html = editor.getHTML();
            onChange(html);
        },
        editorProps: {
            attributes: {
                class: 'tiptap-editor-content',
            },
        },
    });

    return (
        <div className="tiptap-editor">
            <MenuBar editor={editor} />
            <EditorContent editor={editor} placeholder={placeholder} />
        </div>
    );
}
