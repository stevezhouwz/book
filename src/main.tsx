import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

// 阻止移动端双指缩放与长按菜单带来的“网页感”
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('contextmenu', (e) => {
  const t = e.target as HTMLElement;
  if (!t.closest('input, textarea')) e.preventDefault();
});

createRoot(document.getElementById('root')!).render(<App />);
