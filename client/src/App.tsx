import { useState } from 'react'
import './App.css'

function App() {
  const [email, setEmail] = useState('')
  const [submitted, setSubmitted] = useState(false)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (email) {
      setSubmitted(true)
      setEmail('')
      setTimeout(() => setSubmitted(false), 3000)
    }
  }

  return (
    <div className="coming-soon-container">
      <div className="coming-soon-content">
        <div className="coming-soon-header">
          <h1 className="coming-soon-title">UltraCare</h1>
          <p className="coming-soon-subtitle">Coming Soon</p>
        </div>

        <div className="coming-soon-main">
          <h2>Radiology Reporting & Practice Management Platform</h2>
          <p className="coming-soon-description">
            UltraCare is an intelligent platform for radiologists to streamline medical imaging reporting combined with comprehensive practice management. With AI-powered insights for Sonography, X-Ray, CT Scan, and MRI reports, plus integrated accounting for day-wise, month-wise, and domain-wise collection tracking.
          </p>

          <form onSubmit={handleSubmit} className="coming-soon-form">
            <input
              type="email"
              placeholder="Enter your email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="coming-soon-input"
            />
            <button type="submit" className="coming-soon-button">
              Notify Me
            </button>
          </form>

          {submitted && (
            <div className="coming-soon-success">
              ✓ Thanks! We'll keep you updated.
            </div>
          )}
        </div>

        <div className="coming-soon-features">
          <div className="feature">
            <div className="feature-icon">🩻</div>
            <h3>X-Ray Reporting</h3>
            <p>Fast and accurate X-ray analysis</p>
          </div>
          <div className="feature">
            <div className="feature-icon">🔬</div>
            <h3>Sonography</h3>
            <p>Ultrasound reporting made easy</p>
          </div>
          <div className="feature">
            <div className="feature-icon">🧠</div>
            <h3>CT Scan</h3>
            <p>Comprehensive CT analysis</p>
          </div>
          <div className="feature">
            <div className="feature-icon">💫</div>
            <h3>MRI Reporting</h3>
            <p>Detailed MRI insights</p>
          </div>
          <div className="feature">
            <div className="feature-icon">🤖</div>
            <h3>AI Assistant</h3>
            <p>Your intelligent junior doctor</p>
          </div>
          <div className="feature">
            <div className="feature-icon">💰</div>
            <h3>Day-Wise Collection</h3>
            <p>Daily revenue tracking</p>
          </div>
          <div className="feature">
            <div className="feature-icon">📊</div>
            <h3>Month-Wise Analytics</h3>
            <p>Monthly collection reports</p>
          </div>
          <div className="feature">
            <div className="feature-icon">🏆</div>
            <h3>Domain-Wise Breakdown</h3>
            <p>Revenue by service type</p>
          </div>
          <div className="feature">
            <div className="feature-icon">⚡</div>
            <h3>Efficient Workflow</h3>
            <p>Save time, improve accuracy</p>
          </div>
        </div>

        <footer className="coming-soon-footer">
          <p>&copy; 2026 UltraCare. All rights reserved.</p>
        </footer>
      </div>
    </div>
  )
}

export default App
