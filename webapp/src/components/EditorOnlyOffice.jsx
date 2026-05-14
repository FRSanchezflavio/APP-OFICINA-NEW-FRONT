import { useEffect, useRef, useState } from 'react';
import { DocumentEditor } from '@onlyoffice/document-editor-react';
import './EditorOnlyOffice.css';

const EditorOnlyOffice = ({ contenido, onChange, mostrarCabecera = true }) => {
    const [documentConfig, setDocumentConfig] = useState(null);
    const editorRef = useRef(null);

    useEffect(() => {
        // Configuración del editor OnlyOffice
        const config = {
            document: {
                fileType: 'docx',
                key: `doc_${Date.now()}`, // Clave única por documento
                title: 'Informe Estadístico',
                url: '', // URL del documento (lo generaremos dinámicamente)
                permissions: {
                    edit: true,
                    download: true,
                    print: true,
                }
            },
            documentType: 'word',
            editorConfig: {
                mode: 'edit',
                lang: 'es',
                customization: {
                    autosave: true,
                    forcesave: true,
                    compactHeader: false,
                    compactToolbar: false,
                    logo: {
                        image: '/ESTADISTICA-Y-SITUACION.png',
                        imageEmbedded: '/ESTADISTICA-Y-SITUACION.png',
                        url: ''
                    }
                },
                user: {
                    id: 'user1',
                    name: 'Usuario'
                },
                callbackUrl: 'http://localhost:3000/api/documentos/callback' // Endpoint para guardar
            },
            height: '100%',
            width: '100%',
            events: {
                onDocumentReady: () => {
                    console.log('Documento listo');
                },
                onDocumentStateChange: (event) => {
                    if (onChange) {
                        // Aquí deberías obtener el contenido del documento
                        console.log('Documento modificado', event);
                    }
                }
            }
        };

        setDocumentConfig(config);
    }, []);

    if (!documentConfig) {
        return (
            <div className="editor-onlyoffice-loading">
                <div className="loading-spinner"></div>
                <p>Cargando editor...</p>
            </div>
        );
    }

    return (
        <div className="editor-onlyoffice-container">
            {/* Nota: OnlyOffice requiere un Document Server corriendo */}
            <div className="onlyoffice-note">
                <strong>⚠️ Nota:</strong> OnlyOffice requiere un Document Server corriendo en segundo plano.
                <br />
                Para desarrollo local, necesitas:
                <br />
                1. Instalar Docker Desktop
                <br />
                2. Ejecutar: <code>docker run -i -t -d -p 8080:80 onlyoffice/documentserver</code>
                <br />
                3. Esperar ~2 minutos para que inicie
                <br />
                4. Recargar esta página
            </div>
            
            <div className="editor-wrapper">
                <DocumentEditor
                    id="onlyoffice-editor"
                    documentServerUrl="http://localhost:8080/"
                    config={documentConfig}
                    events_onDocumentReady={() => console.log('OnlyOffice ready')}
                />
            </div>
        </div>
    );
};

export default EditorOnlyOffice;
