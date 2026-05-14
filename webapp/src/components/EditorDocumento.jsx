import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextAlign from '@tiptap/extension-text-align';
import { TextStyle } from '@tiptap/extension-text-style';
import { Color } from '@tiptap/extension-color';
import Placeholder from '@tiptap/extension-placeholder';
import Image from '@tiptap/extension-image';
import { ImagenFlotante } from './ImagenFlotanteExtension';
import { PageBreak } from './PageBreakExtension';
import { useState, useEffect, useRef, forwardRef, useImperativeHandle } from 'react';
import { 
    Bold, Italic, Underline as UnderlineIcon, List, ListOrdered, 
    AlignLeft, AlignCenter, AlignRight, AlignJustify, Undo, Redo,
    Type, Minus, Plus, FileText
} from 'lucide-react';
import './EditorDocumento.css';

const MenuBarPrincipal = ({ editor }) => {
    const [fontSize, setFontSize] = useState(14);
    const [showColorPicker, setShowColorPicker] = useState(false);

    if (!editor) return null;

    const colors = [
        '#000000', '#434343', '#666666', '#999999', '#b7b7b7', '#cccccc', '#d9d9d9', '#efefef', '#f3f3f3', '#ffffff',
        '#980000', '#ff0000', '#ff9900', '#ffff00', '#00ff00', '#00ffff', '#4a86e8', '#0000ff', '#9900ff', '#ff00ff',
        '#e6b8af', '#f4cccc', '#fce5cd', '#fff2cc', '#d9ead3', '#d0e0e3', '#c9daf8', '#cfe2f3', '#d9d2e9', '#ead1dc',
    ];

    const changeFontSize = (delta) => {
        const newSize = Math.max(8, Math.min(72, fontSize + delta));
        setFontSize(newSize);
        editor.chain().focus().setMark('textStyle', { fontSize: `${newSize}px` }).run();
    };

    return (
        <div className="editor-menubar">
            <div className="menubar-section">
                <button
                    onClick={() => editor.chain().focus().undo().run()}
                    disabled={!editor.can().undo()}
                    title="Deshacer (Ctrl+Z)"
                    className="btn-tool"
                >
                    <Undo size={18} />
                </button>
                <button
                    onClick={() => editor.chain().focus().redo().run()}
                    disabled={!editor.can().redo()}
                    title="Rehacer (Ctrl+Y)"
                    className="btn-tool"
                >
                    <Redo size={18} />
                </button>
            </div>

            <div className="menubar-divider" />

            <div className="menubar-section">
                <select
                    onChange={(e) => {
                        const value = e.target.value;
                        if (value === 'p') {
                            editor.chain().focus().setParagraph().run();
                        } else {
                            editor.chain().focus().toggleHeading({ level: parseInt(value) }).run();
                        }
                    }}
                    value={
                        editor.isActive('heading', { level: 1 }) ? '1' :
                        editor.isActive('heading', { level: 2 }) ? '2' :
                        editor.isActive('heading', { level: 3 }) ? '3' : 'p'
                    }
                    className="select-estilo"
                >
                    <option value="p">Normal</option>
                    <option value="1">Título 1</option>
                    <option value="2">Título 2</option>
                    <option value="3">Título 3</option>
                </select>
            </div>

            <div className="menubar-divider" />

            <div className="menubar-section font-size-controls">
                <button onClick={() => changeFontSize(-1)} className="btn-tool btn-small" title="Reducir tamaño">
                    <Minus size={14} />
                </button>
                <span className="font-size-display">{fontSize}</span>
                <button onClick={() => changeFontSize(1)} className="btn-tool btn-small" title="Aumentar tamaño">
                    <Plus size={14} />
                </button>
            </div>

            <div className="menubar-divider" />

            <div className="menubar-section">
                <button
                    onClick={() => editor.chain().focus().toggleBold().run()}
                    className={`btn-tool ${editor.isActive('bold') ? 'is-active' : ''}`}
                    title="Negrita (Ctrl+B)"
                >
                    <Bold size={18} />
                </button>
                <button
                    onClick={() => editor.chain().focus().toggleItalic().run()}
                    className={`btn-tool ${editor.isActive('italic') ? 'is-active' : ''}`}
                    title="Cursiva (Ctrl+I)"
                >
                    <Italic size={18} />
                </button>
                <button
                    onClick={() => editor.chain().focus().toggleUnderline().run()}
                    className={`btn-tool ${editor.isActive('underline') ? 'is-active' : ''}`}
                    title="Subrayado (Ctrl+U)"
                >
                    <UnderlineIcon size={18} />
                </button>
                
                <div className="color-picker-container">
                    <button
                        onClick={() => setShowColorPicker(!showColorPicker)}
                        className="btn-tool btn-color"
                        title="Color de texto"
                    >
                        <Type size={18} />
                        <div className="color-indicator" style={{ backgroundColor: '#000000' }} />
                    </button>
                    {showColorPicker && (
                        <div className="color-picker-popup">
                            <div className="color-grid">
                                {colors.map(color => (
                                    <button
                                        key={color}
                                        className="color-btn"
                                        style={{ backgroundColor: color }}
                                        onClick={() => {
                                            editor.chain().focus().setColor(color).run();
                                            setShowColorPicker(false);
                                        }}
                                    />
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            <div className="menubar-divider" />

            <div className="menubar-section">
                <button
                    onClick={() => editor.chain().focus().setTextAlign('left').run()}
                    className={`btn-tool ${editor.isActive({ textAlign: 'left' }) ? 'is-active' : ''}`}
                    title="Alinear izquierda"
                >
                    <AlignLeft size={18} />
                </button>
                <button
                    onClick={() => editor.chain().focus().setTextAlign('center').run()}
                    className={`btn-tool ${editor.isActive({ textAlign: 'center' }) ? 'is-active' : ''}`}
                    title="Centrar"
                >
                    <AlignCenter size={18} />
                </button>
                <button
                    onClick={() => editor.chain().focus().setTextAlign('right').run()}
                    className={`btn-tool ${editor.isActive({ textAlign: 'right' }) ? 'is-active' : ''}`}
                    title="Alinear derecha"
                >
                    <AlignRight size={18} />
                </button>
                <button
                    onClick={() => editor.chain().focus().setTextAlign('justify').run()}
                    className={`btn-tool ${editor.isActive({ textAlign: 'justify' }) ? 'is-active' : ''}`}
                    title="Justificar"
                >
                    <AlignJustify size={18} />
                </button>
            </div>

            <div className="menubar-divider" />

            <div className="menubar-section">
                <button
                    onClick={() => editor.chain().focus().toggleBulletList().run()}
                    className={`btn-tool ${editor.isActive('bulletList') ? 'is-active' : ''}`}
                    title="Lista con viñetas"
                >
                    <List size={18} />
                </button>
                <button
                    onClick={() => editor.chain().focus().toggleOrderedList().run()}
                    className={`btn-tool ${editor.isActive('orderedList') ? 'is-active' : ''}`}
                    title="Lista numerada"
                >
                    <ListOrdered size={18} />
                </button>
            </div>

            <div className="menubar-divider" />

            <div className="menubar-section">
                <button
                    onClick={() => editor.chain().focus().setPageBreak().run()}
                    className="btn-tool"
                    title="Insertar salto de página (Ctrl+Enter)"
                >
                    <FileText size={18} />
                </button>
            </div>
        </div>
    );
};

const EditorDocumento = forwardRef(({ contenido, onChange, mostrarCabecera = true }, ref) => {
    const [paginaActual, setPaginaActual] = useState(1);
    const [totalPaginas, setTotalPaginas] = useState(1);
    const wrapperRef = useRef(null);
    const editorContainerRef = useRef(null);
    
    // Dimensiones A4 en px (a 96 DPI)
    const ALTURA_PAGINA = 1123;
    const MARGEN_SUPERIOR = 60;
    const MARGEN_INFERIOR = 100; // Margen inferior más grande para que corte antes
    const ALTURA_CABECERA = 574; // Cabecera + margen inferior
    const ALTURA_CONTENIDO_PRIMERA = ALTURA_PAGINA - ALTURA_CABECERA - MARGEN_INFERIOR;
    const ALTURA_CONTENIDO_RESTO = ALTURA_PAGINA - MARGEN_SUPERIOR - MARGEN_INFERIOR;

    // Función para remover fondo blanco de imágenes
    const removerFondoBlanco = async (dataUrl) => {
        return new Promise((resolve) => {
            try {
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');
                
                if (!ctx) {
                    console.error('No se pudo obtener contexto 2D del canvas');
                    resolve(dataUrl);
                    return;
                }
                
                const img = document.createElement('img');
                
                img.onload = () => {
                    try {
                        canvas.width = img.width;
                        canvas.height = img.height;
                        ctx.drawImage(img, 0, 0);
                        
                        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                        const data = imageData.data;
                        
                        // Remover pixeles blancos o casi blancos
                        for (let i = 0; i < data.length; i += 4) {
                            const r = data[i];
                            const g = data[i + 1];
                            const b = data[i + 2];
                            
                            // Si es blanco o muy cercano a blanco, hacer transparente
                            if (r > 220 && g > 220 && b > 220) {
                                data[i + 3] = 0;
                            }
                        }
                        
                        ctx.putImageData(imageData, 0, 0);
                        resolve(canvas.toDataURL('image/png'));
                    } catch (error) {
                        console.error('Error procesando imagen:', error);
                        resolve(dataUrl);
                    }
                };
                
                img.onerror = (error) => {
                    console.error('Error cargando imagen:', error);
                    resolve(dataUrl);
                };
                
                img.onabort = () => {
                    console.error('Carga de imagen abortada');
                    resolve(dataUrl);
                };
                
                img.src = dataUrl;
            } catch (error) {
                console.error('Error en removerFondoBlanco:', error);
                resolve(dataUrl);
            }
        });
    };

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
            Image.configure({
                inline: true,
                allowBase64: true,
            }),
            Placeholder.configure({
                placeholder: 'Comienza a escribir tu informe aquí...',
            }),
            ImagenFlotante,
            PageBreak,
        ],
        content: contenido || '',
        onUpdate: ({ editor }) => {
            const html = editor.getHTML();
            onChange(html);
            setTimeout(calcularPaginas, 10);
        },
        editorProps: {
            attributes: {
                class: 'documento-editor-content',
                spellcheck: 'false',
            },
            handlePaste: (view, event) => {
                const items = event.clipboardData?.items;
                if (!items) return false;

                for (let i = 0; i < items.length; i++) {
                    if (items[i].type.indexOf('image') !== -1) {
                        event.preventDefault();
                        const blob = items[i].getAsFile();
                        const reader = new FileReader();
                        reader.onload = async (e) => {
                            // Remover fondo blanco de la imagen
                            const imagenSinFondo = await removerFondoBlanco(e.target.result);
                            
                            // Usar view.state y view.dispatch para insertar
                            const { schema, tr } = view.state;
                            const node = schema.nodes.imagenFlotante.create({
                                src: imagenSinFondo,
                                width: 200,
                                x: 100,
                                y: 100
                            });
                            const transaction = tr.insert(tr.selection.from, node);
                            view.dispatch(transaction);
                        };
                        reader.readAsDataURL(blob);
                        return true;
                    }
                }
                return false;
            },
        },
    });

    useImperativeHandle(ref, () => ({
        getHTML: () => editor?.getHTML() || '',
        getEditor: () => editor,
    }));

    const calcularPaginas = () => {
        if (editorContainerRef.current) {
            const alturaContenido = editorContainerRef.current.scrollHeight;
            
            let paginas = 1;
            let alturaRestante = alturaContenido;
            
            if (alturaRestante > ALTURA_CONTENIDO_PRIMERA) {
                alturaRestante -= ALTURA_CONTENIDO_PRIMERA;
                paginas++;
                
                while (alturaRestante > ALTURA_CONTENIDO_RESTO) {
                    alturaRestante -= ALTURA_CONTENIDO_RESTO;
                    paginas++;
                }
            }
            
            setTotalPaginas(Math.max(1, paginas));
        }
    };

    useEffect(() => {
        const timer = setTimeout(calcularPaginas, 100);
        window.addEventListener('resize', calcularPaginas);
        return () => {
            clearTimeout(timer);
            window.removeEventListener('resize', calcularPaginas);
        };
    }, []);

    const handleScroll = (e) => {
        const scrollTop = e.target.scrollTop;
        const paginaCalculada = Math.floor(scrollTop / (ALTURA_PAGINA + 20)) + 1;
        setPaginaActual(Math.min(Math.max(1, paginaCalculada), totalPaginas));
    };

    // Calcular altura total del documento (todas las páginas con gaps)
    const GAP_ENTRE_PAGINAS = 20;
    const alturaTotal = totalPaginas === 1 
        ? ALTURA_PAGINA 
        : (ALTURA_PAGINA * totalPaginas) + (GAP_ENTRE_PAGINAS * (totalPaginas - 1));

    return (
        <div className="editor-documento-container">
            <MenuBarPrincipal editor={editor} />
            
            <div className="editor-documento-wrapper" ref={wrapperRef} onScroll={handleScroll}>
                <div className="contenido-sobre-paginas">
                    {mostrarCabecera && (
                        <div className="documento-cabecera">
                            <img 
                                src="/ESTADISTICA-Y-SITUACION.png" 
                                alt="Estadística y Situación"
                                className="cabecera-imagen"
                                crossOrigin="anonymous"
                            />
                        </div>
                    )}
                    
                    <div ref={editorContainerRef} className="documento-contenido-editable">
                        <EditorContent editor={editor} />
                    </div>
                </div>
            </div>

            <div className="editor-statusbar">
                <span>Página {paginaActual} de {totalPaginas}</span>
            </div>
        </div>
    );
});

EditorDocumento.displayName = 'EditorDocumento';

export default EditorDocumento;
