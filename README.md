# Game Store

A small Steam-style game store built as a university project with Node.js, Express and SQLite.

## Features
- Browse, search, filter and sort games
- Sign up and log in (passwords hashed with scrypt)
- Shopping cart and checkout
- Library of the games you own
- Separate pages for the store, library, cart and login
- Input validation and a limit on failed login attempts

## Requirements
Node.js 22.13 or newer

## Run it
```bash
cd games-store
npm install
npm start
```
Then open http://localhost:3000

## Game covers
Put PNG images in `games-store/public/covers/`, named by game ID (`1.png` to `12.png`).
A portrait size of 600 x 900 works best. Cover art belongs to the respective publishers.

## Project structure
```
games-store/
  server.js       API and database
  package.json
  public/
    index.html    Store
    library.html  My library
    cart.html     Cart
    login.html    Log in and sign up
    script.js     Front-end logic
    style.css     Styles
    covers/       Game images
```

## Tech
Node.js, Express, SQLite (`node:sqlite`), HTML, CSS, JavaScript

## Note
The checkout is a demo. No real payments are made.
