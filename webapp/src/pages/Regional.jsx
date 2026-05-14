import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { ArrowLeft, Building2 } from 'lucide-react';
import './Regional.css';

function Regional() {
    const { id } = useParams();
    const navigate = useNavigate();
    const [comisarias, setComisarias] = useState([]);
    const [regionalNombre, setRegionalNombre] = useState('');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        cargarComisarias();
    }, [id]);

    const cargarComisarias = async () => {
        try {
            const [comisariasRes, regionalesRes] = await Promise.all([
                api.get(`/regionales/${id}/comisarias`),
                api.get('/regionales')
            ]);
            
            // Ordenar comisarías: primero por número, luego alfabéticamente
            const comisariasOrdenadas = comisariasRes.data.sort((a, b) => {
                // Extraer número de "Comisaria X" o "Comisaría X" (con o sin tilde)
                const matchA = a.nombre.match(/Comisar[ií]a\s*(N°|Nº|n°|nº)?\s*(\d+)/i);
                const matchB = b.nombre.match(/Comisar[ií]a\s*(N°|Nº|n°|nº)?\s*(\d+)/i);
                
                const numA = matchA ? parseInt(matchA[2]) : null;
                const numB = matchB ? parseInt(matchB[2]) : null;
                
                // Si ambos tienen número, ordenar por número
                if (numA !== null && numB !== null) {
                    return numA - numB;
                }
                
                // Si solo A tiene número, va primero
                if (numA !== null) return -1;
                
                // Si solo B tiene número, va primero
                if (numB !== null) return 1;
                
                // Si ninguno tiene número, ordenar alfabéticamente
                return a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' });
            });
            
            setComisarias(comisariasOrdenadas);
            const regional = regionalesRes.data.find(r => r.id_regional === parseInt(id));
            setRegionalNombre(regional?.nombre_regional || '');
        } catch (error) {
            console.error('Error cargando comisarías:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleComisariaClick = (comisariaId) => {
        navigate(`/comisaria/${comisariaId}`);
    };

    if (loading) {
        return <div className="loading">Cargando comisarías...</div>;
    }

    return (
        <div className="regional-container">
            <div className="regional-header">
                <button onClick={() => navigate('/')} className="btn-back">
                    <ArrowLeft size={20} />
                    Volver
                </button>
                <h1>Regional {regionalNombre}</h1>
                <p>{comisarias.length} comisarías</p>
            </div>

            <div className="comisarias-grid">
                {comisarias.map((comisaria) => (
                    <div
                        key={comisaria.id}
                        className="comisaria-card"
                        onClick={() => handleComisariaClick(comisaria.id)}
                    >
                        <Building2 size={32} />
                        <h3>{comisaria.nombre}</h3>
                        <span className={`badge ${comisaria.activa ? 'activa' : 'inactiva'}`}>
                            {comisaria.activa ? 'Activa' : 'Inactiva'}
                        </span>
                    </div>
                ))}
            </div>
        </div>
    );
}

export default Regional;
