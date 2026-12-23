import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import PublicBooking from './pages/PublicBooking';
import BarberPanel from './pages/BarberPanel';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<PublicBooking />} />
        <Route path="/barbero" element={<BarberPanel />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
