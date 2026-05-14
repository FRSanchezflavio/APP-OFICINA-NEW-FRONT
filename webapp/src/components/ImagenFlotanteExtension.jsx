import { Node } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { NodeViewWrapper } from '@tiptap/react';
import { useState, useRef, useEffect } from 'react';

const ImagenFlotanteComponent = ({ node, updateAttributes, deleteNode, selected, getPos, editor }) => {
    const [isDragging, setIsDragging] = useState(false);
    const [isResizing, setIsResizing] = useState(false);
    const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
    const [resizeStart, setResizeStart] = useState({ x: 0, y: 0, width: 0, height: 0 });
    const imgRef = useRef(null);

    const { src, alt, width, height, x, y } = node.attrs;

    const handleMouseDown = (e) => {
        // No hacer nada si se hace click en el resize handle o en el botón de eliminar
        if (e.target.classList.contains('resize-handle') || e.target.tagName === 'BUTTON') {
            return;
        }
        e.preventDefault();
        e.stopPropagation();
        
        // Seleccionar el nodo en el editor
        if (editor && getPos) {
            const pos = getPos();
            editor.commands.setNodeSelection(pos);
        }
        
        setIsDragging(true);
        setDragStart({
            x: e.clientX - (x || 0),
            y: e.clientY - (y || 0)
        });
    };

    const handleResizeMouseDown = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsResizing(true);
        setResizeStart({
            x: e.clientX,
            y: e.clientY,
            width: width || imgRef.current?.offsetWidth || 200,
            height: height || imgRef.current?.offsetHeight || 200
        });
    };

    useEffect(() => {
        const handleMouseMove = (e) => {
            if (isDragging) {
                const newX = e.clientX - dragStart.x;
                const newY = e.clientY - dragStart.y;
                updateAttributes({ x: newX, y: newY });
            } else if (isResizing) {
                const deltaX = e.clientX - resizeStart.x;
                const deltaY = e.clientY - resizeStart.y;
                const newWidth = Math.max(50, resizeStart.width + deltaX);
                const aspectRatio = resizeStart.width / resizeStart.height;
                const newHeight = newWidth / aspectRatio;
                updateAttributes({ width: newWidth, height: newHeight });
            }
        };

        const handleMouseUp = () => {
            setIsDragging(false);
            setIsResizing(false);
        };

        if (isDragging || isResizing) {
            document.addEventListener('mousemove', handleMouseMove);
            document.addEventListener('mouseup', handleMouseUp);
            return () => {
                document.removeEventListener('mousemove', handleMouseMove);
                document.removeEventListener('mouseup', handleMouseUp);
            };
        }
    }, [isDragging, isResizing, dragStart, resizeStart, updateAttributes]);

    return (
        <NodeViewWrapper className="imagen-flotante-wrapper" style={{ display: 'contents' }}>
            <div
                className={`imagen-flotante ${selected ? 'selected' : ''}`}
                style={{
                    position: 'absolute',
                    left: `${x || 0}px`,
                    top: `${y || 0}px`,
                    width: width ? `${width}px` : 'auto',
                    height: height ? `${height}px` : 'auto',
                    cursor: isDragging ? 'grabbing' : 'grab',
                    zIndex: 9999,
                    userSelect: 'none',
                    pointerEvents: 'auto'
                }}
                onMouseDown={handleMouseDown}
            >
                <img
                    ref={imgRef}
                    src={src}
                    alt={alt || ''}
                    style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'contain',
                        border: selected ? '2px solid #1a56a0' : '2px solid rgba(107, 157, 214, 0.3)',
                        pointerEvents: 'none',
                        transition: 'border 0.2s'
                    }}
                    draggable={false}
                />
                {selected && (
                    <>
                        {/* Esquinas de redimensionamiento */}
                        <div
                            className="resize-handle se"
                            onMouseDown={handleResizeMouseDown}
                            style={{
                                position: 'absolute',
                                bottom: '-8px',
                                right: '-8px',
                                width: '16px',
                                height: '16px',
                                background: '#1a56a0',
                                border: '2px solid white',
                                borderRadius: '50%',
                                cursor: 'se-resize',
                                zIndex: 10001,
                                boxShadow: '0 2px 4px rgba(0,0,0,0.3)'
                            }}
                        />
                        <div
                            className="resize-handle ne"
                            onMouseDown={handleResizeMouseDown}
                            style={{
                                position: 'absolute',
                                top: '-8px',
                                right: '-8px',
                                width: '16px',
                                height: '16px',
                                background: '#1a56a0',
                                border: '2px solid white',
                                borderRadius: '50%',
                                cursor: 'ne-resize',
                                zIndex: 10001,
                                boxShadow: '0 2px 4px rgba(0,0,0,0.3)'
                            }}
                        />
                        <div
                            className="resize-handle sw"
                            onMouseDown={handleResizeMouseDown}
                            style={{
                                position: 'absolute',
                                bottom: '-8px',
                                left: '-8px',
                                width: '16px',
                                height: '16px',
                                background: '#1a56a0',
                                border: '2px solid white',
                                borderRadius: '50%',
                                cursor: 'sw-resize',
                                zIndex: 10001,
                                boxShadow: '0 2px 4px rgba(0,0,0,0.3)'
                            }}
                        />
                        <div
                            className="resize-handle nw"
                            onMouseDown={handleResizeMouseDown}
                            style={{
                                position: 'absolute',
                                top: '-8px',
                                left: '-8px',
                                width: '16px',
                                height: '16px',
                                background: '#1a56a0',
                                border: '2px solid white',
                                borderRadius: '50%',
                                cursor: 'nw-resize',
                                zIndex: 10001,
                                boxShadow: '0 2px 4px rgba(0,0,0,0.3)'
                            }}
                        />
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                deleteNode();
                            }}
                            style={{
                                position: 'absolute',
                                top: '-12px',
                                right: '-12px',
                                width: '24px',
                                height: '24px',
                                background: '#e74c3c',
                                color: 'white',
                                border: '2px solid white',
                                borderRadius: '50%',
                                cursor: 'pointer',
                                fontSize: '16px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontWeight: 'bold',
                                zIndex: 10002,
                                boxShadow: '0 2px 4px rgba(0,0,0,0.3)'
                            }}
                        >
                            ×
                        </button>
                    </>
                )}
            </div>
        </NodeViewWrapper>
    );
};

export const ImagenFlotante = Node.create({
    name: 'imagenFlotante',
    group: 'block',
    atom: true,
    draggable: false,

    addAttributes() {
        return {
            src: {
                default: null,
            },
            alt: {
                default: null,
            },
            width: {
                default: 200,
            },
            height: {
                default: null,
            },
            x: {
                default: 100,
            },
            y: {
                default: 100,
            },
        };
    },

    parseHTML() {
        return [
            {
                tag: 'img[data-type="flotante"]',
            },
        ];
    },

    renderHTML({ HTMLAttributes }) {
        return ['img', { ...HTMLAttributes, 'data-type': 'flotante' }];
    },

    addNodeView() {
        return ReactNodeViewRenderer(ImagenFlotanteComponent);
    },

    addCommands() {
        return {
            setImagenFlotante: (options) => ({ commands }) => {
                return commands.insertContent({
                    type: this.name,
                    attrs: options,
                });
            },
        };
    },
});
