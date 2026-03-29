import { AuthProvider } from './context/AuthContext';
import { AppRouter } from './components/AppRouter';
import './index.css';

function App() {
  return (
    <AuthProvider>
      <AppRouter />
    </AuthProvider>
  );
}

export default App;
