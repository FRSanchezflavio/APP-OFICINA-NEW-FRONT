import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { FormInput, PrimaryButton } from '../components/sic/index';
import { Shield } from 'lucide-react';

function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { login } = useAuth();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email.trim()) {
      setError('Ingrese su email institucional');
      return;
    }
    if (!password.trim()) {
      setError('Ingrese su contraseña');
      return;
    }

    setLoading(true);

    try {
      const result = await login(email, password);
      if (result.success) {
        navigate('/');
      } else {
        setError(result.error);
      }
    } catch (err) {
      setError('Error de conexión. Intente nuevamente.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center bg-gradient-to-br from-brand-dark via-[#162240] to-[#0f1a30] px-4 py-8">
      {/* Subtle background pattern */}
      <div className="absolute inset-0 opacity-[0.03]" style={{
        backgroundImage: `radial-gradient(circle at 25% 25%, #fff 1px, transparent 1px),
                          radial-gradient(circle at 75% 75%, #fff 1px, transparent 1px)`,
        backgroundSize: '50px 50px'
      }} />

      <div className="relative w-full max-w-md animate-slide-up">
        {/* Login Card */}
        <div className="bg-white rounded-2xl shadow-modal p-8 md:p-10">
          {/* Police Seal */}
          <div className="flex flex-col items-center mb-8">
            <div className="w-20 h-20 mb-4 relative">
              <img
                src="/LOGOPOLICIA.png"
                alt="Sello de la Policía de Tucumán"
                className="w-full h-full object-contain drop-shadow-lg"
                onError={(e) => {
                  e.target.style.display = 'none';
                  e.target.nextSibling.style.display = 'flex';
                }}
              />
              <div className="w-full h-full rounded-full bg-brand-dark hidden items-center justify-center absolute inset-0">
                <Shield className="w-10 h-10 text-brand-gold" />
              </div>
            </div>

            <h1 className="font-serif text-2xl md:text-[28px] font-bold text-brand-dark text-center leading-tight">
              Sistema de Inteligencia<br />Criminal
            </h1>
          </div>

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <FormInput
              label="Email Institucional"
              type="email"
              id="login-email"
              placeholder="Email Institucional"
              value={email}
              onChange={(e) => { setEmail(e.target.value); setError(''); }}
              required
            />

            <FormInput
              label="Contraseña"
              type="password"
              id="login-password"
              placeholder="••••••••••"
              value={password}
              onChange={(e) => { setPassword(e.target.value); setError(''); }}
              required
              showPasswordToggle
              showPassword={showPassword}
              onTogglePassword={() => setShowPassword(s => !s)}
            />

            {error && (
              <div className="px-4 py-3 bg-state-error-light border border-state-error/30 rounded-lg text-sm text-state-error text-center animate-fade-in">
                {error}
              </div>
            )}

            <PrimaryButton
              type="submit"
              fullWidth
              loading={loading}
              disabled={loading}
            >
              Ingresar
            </PrimaryButton>
          </form>

          {/* Forgot Password Link */}
          <div className="mt-5 text-center">
            <button className="text-sm text-text-secondary hover:text-brand-navy transition-colors cursor-pointer focus:outline-none">
              ¿Olvidaste tu contraseña?
            </button>
          </div>
        </div>

        {/* Footer text */}
        <p className="text-center text-xs text-white/40 mt-6">
          © {new Date().getFullYear()} Policía de Tucumán — Todos los derechos reservados
        </p>
      </div>
    </main>
  );
}

export default Login;
