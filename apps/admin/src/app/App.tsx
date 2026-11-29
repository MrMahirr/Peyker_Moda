import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ThemeProvider, useTheme } from '@/context/ThemeContext';
import { PosProvider } from '@/context/PosContext';
import { AppRoutes } from '@/router/appRoutes';
import { Toaster } from 'sonner';

function ThemedToaster() {
  const { theme } = useTheme();

  return (
    <Toaster
      position="top-center"
      richColors
      theme={theme}
      toastOptions={{
        style: {
          background: 'var(--color-surface)',
          border: '1px solid var(--color-zinc-200)',
          borderRadius: '12px',
          boxShadow: '0 4px 24px rgb(0 0 0 / 0.12)',
          padding: '14px 16px',
          fontFamily: "'Inter', system-ui, sans-serif",
        },
        classNames: {
          title: 'text-zinc-800 font-semibold text-sm',
          description: 'text-zinc-500 text-xs',
          actionButton: 'bg-primary text-white font-medium text-xs py-2 px-4 rounded-lg',
          cancelButton: 'bg-zinc-100 text-zinc-600 font-medium text-xs py-2 px-4 rounded-lg',
          toast: 'font-sans',
        },
      }}
    />
  );
}

function App() {
  return (
    <BrowserRouter
      future={{
        v7_startTransition: true,
        v7_relativeSplatPath: true,
      }}
    >
      <AuthProvider>
        <ThemeProvider>
          <PosProvider>
            <AppRoutes />
          </PosProvider>
          <ThemedToaster />
        </ThemeProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
