#!/bin/bash
# Start both Vite and Electron

cd "$(dirname "$0")"

# Kill existing processes
pkill -f "vite" 2>/dev/null
pkill -f "electron" 2>/dev/null
sleep 1

# Start Vite
echo "Starting Vite..."
npx vite &
VITE_PID=$!

# Wait for Vite to be ready
sleep 3

# Start Electron
echo "Starting Electron..."
npx electron . &
ELECTRON_PID=$!

echo "Vite PID: $VITE_PID"
echo "Electron PID: $ELECTRON_PID"

# Wait for either process to exit
wait
