set -e
git clone -q https://github.com/LazyyTurtle/Poker-trainer.git src
cd src
git checkout -q 5ad1a76   # change to the commit you want live
cd ..
mkdir -p public
cp -r src/. public/
rm -rf public/.git public/README.md public/.nojekyll public/source
