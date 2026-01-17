import { BrowserRouter as Router, Routes, Route, Link } from 'react-router-dom';
import WebhookConfig from './WebhookConfig';
import ApiDocs from './ApiDocs';
import './App.css';

function App() {
  return (
    <Router>
      <div className="app-container">
        <nav>
          <ul>
            <li><Link to="/dashboard/webhooks">Webhooks</Link></li>
            <li><Link to="/dashboard/docs">Documentation</Link></li>
          </ul>
        </nav>

        <main>
          <Routes>
            <Route path="/dashboard/webhooks" element={<WebhookConfig />} />
            <Route path="/dashboard/docs" element={<ApiDocs />} />
            <Route path="/" element={<div><h2>Welcome to Dashboard</h2><p>Select a menu item.</p></div>} />
          </Routes>
        </main>
      </div>
    </Router>
  );
}

export default App;

