import { createRoot } from 'react-dom/client';
import '../../lib/ui/tokens.css';
import './panel.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(<App />);
