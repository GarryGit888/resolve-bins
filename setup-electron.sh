#!/bin/bash
# Setup Electron binary for development

SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
ELECTRON_DIR="$SCRIPT_DIR/node_modules/electron"
DIST_DIR="$ELECTRON_DIR/dist"

# Create dist directory
mkdir -p "$DIST_DIR"

# Download Electron if not present
if [ ! -d "$DIST_DIR/Electron.app" ]; then
    echo "Downloading Electron v33.3.1..."
    curl -L "https://registry.npmmirror.com/-/binary/electron/v33.3.1/electron-v33.3.1-darwin-arm64.zip" -o /tmp/electron.zip
    unzip -q /tmp/electron.zip -d "$DIST_DIR"
    rm /tmp/electron.zip
    echo "Electron downloaded successfully"
fi

# Create path.txt
printf "Electron.app/Contents/MacOS/Electron" > "$ELECTRON_DIR/path.txt"

echo "Electron setup complete"
echo "Version: $("$DIST_DIR/Electron.app/Contents/MacOS/Electron" --version)"
