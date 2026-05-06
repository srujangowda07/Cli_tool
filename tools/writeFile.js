import fs from "fs/promises";
import path from "path";

export async function writeFile({ filePath, content }) {
  try {
    if (!content || content.length < 100)
      return "Error: content is empty or too short to write.";

    const fullPath = path.resolve(process.cwd(), filePath);

    // Ensure the parent directory exists
    const dir = path.dirname(fullPath);
    await fs.mkdir(dir, { recursive: true });

    await fs.writeFile(fullPath, content, "utf-8");
    return `Successfully wrote to file '${filePath}'.`;
  } catch (error) {
    return `Error writing file '${filePath}': ${error.message}`;
  }
}
