import { exec } from 'child_process';
import path from 'path';
import os from 'os';

export async function openBrowser({ filePath }) {
    return new Promise((resolve) => {
        try {
            const fullPath = path.resolve(process.cwd(), filePath);
            const platform = os.platform();
            
            let command;
            if (platform === 'win32') {
                command = `start "" "${fullPath}"`;
            } else if (platform === 'darwin') {
                command = `open "${fullPath}"`;
            } else {
                command = `xdg-open "${fullPath}"`;
            }

            exec(command, (error) => {
                if (error) {
                    resolve(`Failed to open browser: ${error.message}`);
                } else {
                    resolve(`Opened '${filePath}' in the browser successfully.`);
                }
            });
        } catch (error) {
            resolve(`Error: ${error.message}`);
        }
    });
}
