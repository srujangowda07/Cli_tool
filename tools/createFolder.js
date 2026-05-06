import fs from 'fs/promises';
import path from 'path';

export async function createFolder({ folderPath }) {
    try {
        const fullPath = path.resolve(process.cwd(), folderPath);
        await fs.mkdir(fullPath, { recursive: true });
        return `Folder '${folderPath}' created or already exists.`;
    } catch (error) {
        return `Error creating folder '${folderPath}': ${error.message}`;
    }
}
