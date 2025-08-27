#!/bin/bash

echo "Starting Class Scheduler Platform..."
echo

echo "Installing dependencies..."
npm install
cd client
npm install
cd ..

echo
echo "Starting the application..."
npm run dev
