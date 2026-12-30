import React from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import './base.css'
import { App } from '../app/App'

createRoot(document.getElementById('root')).render(<App />)
