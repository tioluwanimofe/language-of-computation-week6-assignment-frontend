import { useState } from 'react'
import Books from './pages/Books.jsx'
import Members from './pages/Members.jsx'
import Loans from './pages/Loans.jsx'
import './App.css'

const PAGES = { Books, Members, Loans }

export default function App() {
  const [page, setPage] = useState('Books')
  const Page = PAGES[page]
  return (
    <div className="app">
      <header>
        <h1>Library</h1>
        <nav>
          {Object.keys(PAGES).map((name) => (
            <button
              key={name}
              className={name === page ? 'active' : ''}
              onClick={() => setPage(name)}
            >
              {name}
            </button>
          ))}
        </nav>
      </header>
      <main>
        <Page />
      </main>
    </div>
  )
}
