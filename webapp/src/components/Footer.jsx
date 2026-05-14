import './Footer.css';

function Footer() {
  return (
    <footer className="footer-institucional">
      <div className="footer-content">
        <div className="footer-escudo">
          <img
            src="/escudo-policia.png"
            alt="Policía de Tucumán"
            className="footer-logo"
          />
        </div>

        <div className="footer-texto">
          <p className="footer-titulo">Policía de Tucumán</p>
          <p className="footer-subtitulo">Departamento Inteligencia Criminal</p>
          <p className="footer-seccion">
            División Centro de Análisis Estratégico • Sección Análisis Delictual
          </p>
          <p className="footer-year">
            © {new Date().getFullYear()} - S.I.D.I.C - Sistema Integrado de
            Información Criminal
          </p>
        </div>

        <div className="footer-escudo">
          <img
            src="/escudo-dic.png"
            alt="Departamento Inteligencia Criminal"
            className="footer-logo"
          />
        </div>
      </div>
    </footer>
  );
}

export default Footer;
