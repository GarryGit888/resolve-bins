#!/bin/bash
# Test script for Resolve Bins app

cd "$(dirname "$0")"

echo "Starting Vite dev server..."
npx vite &
VITE_PID=$!

sleep 3

echo "Starting Electron app..."
npx electron . &
ELECTRON_PID=$!

echo "Vite PID: $VITE_PID"
echo "Electron PID: $ELECTRON_PID"

sleep 5

echo "Checking processes..."
ps aux | grep -E "(vite|electron)" | grep -v grep

echo ""
echo "App should be running now. Press Ctrl+C to stop."

# Wait for user to stop
wait
