#!/bin/sh
# Testa, constrói e põe a versão nova no link (ramo gh-pages). Só vai a app, nunca dados.
set -e
cd "$(dirname "$0")"
npm test
npm run build
touch dist/.nojekyll
origem=$(git remote get-url origin)
email=$(git config user.email)
nome=$(git config user.name)
pasta=$(mktemp -d)
cp -R dist/. "$pasta"
cd "$pasta"
git init -q -b gh-pages
git config user.email "$email"
git config user.name "$nome"
git add -A
git commit -qm "Publicar a app"
git push -qf "$origem" gh-pages
rm -rf "$pasta"
echo "Publicado"
