import { useState } from 'react'
import Books from './pages/Books.jsx'
import Members from './pages/Members.jsx'
import Loans from './pages/Loans.jsx'
import ThemeToggle from './components/ThemeToggle.jsx'
import './App.css'

const PAGES = {
  Books: { Page: Books, eyebrow: 'The collection', title: '10,000 books, one copy each' },
  Members: { Page: Members, eyebrow: 'The people', title: 'Library members' },
  Loans: { Page: Loans, eyebrow: 'The desk', title: 'Lend and check back in' },
}

export default function App() {
  const [page, setPage] = useState('Books')
  const { Page, eyebrow, title } = PAGES[page]
  return (
    <>
    <div className="lava" aria-hidden="true"><i /><i /><i /><i /></div>
    <div className="app">
      <header className="topbar">
        <a className="brand" href="/" onClick={(e) => (e.preventDefault(), setPage('Books'))}>
          <span className="orb-wrap"><img src="/low-512.png" alt="" width="44" height="44" /></span>
          <span>
            <span className="brand__name">Library</span>
            <span className="brand__sub">Light of the World</span>
          </span>
        </a>
        <nav className="tabs" aria-label="Sections">
          {Object.keys(PAGES).map((name) => (
            <button
              key={name}
              className={name === page ? 'on' : ''}
              aria-current={name === page ? 'page' : undefined}
              onClick={() => setPage(name)}
            >
              {name}
            </button>
          ))}
        </nav>
        <ThemeToggle />
      </header>
      <main>
        <div className="page-head" key={page}>
          <p className="eyebrow">{eyebrow}</p>
          <h1 className="display">{title}</h1>
        </div>
        <div className="page" key={page + '-body'}>
          <Page />
        </div>
      </main>
      <footer className="foot">
        React + Vite frontend, FastAPI backend on <code>127.0.0.1:8000</code>
      </footer>
    </div>
    </>
  )
}
