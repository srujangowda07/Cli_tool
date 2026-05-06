# AI Website Frontend Generator Agent

An autonomous CLI agent designed to analyze target websites and generate standalone, high-quality responsive HTML clones using Tailwind CSS. It uses step-by-step reasoning and integrated tools to build, validate, and preview the output.

## Features

- Autonomous Workflow: Analyzes, plans, writes, and validates website clones.
- Advanced Scraper: Extracts structure, navigation, CTAs, and design hints from any URL.
- Quality Enforcement: Strict validation for responsive design, semantic HTML, and production-ready styling.
- Secure Execution: Sanitized logging and robust JSON handling to ensure stable terminal output.
- Automatic Preview: Opens the generated file in your default browser upon completion.

## Installation

1. Install dependencies:
   ```bash
   npm install
   ```

2. Configure environment variables:
   Create a `.env` file in the root directory and add your Google Gemini API key:
   ```bash
   GEMINI_API_KEY=your_api_key_here
   ```

## Usage

Start the agent:
```bash
npm start
```

Enter the target website URL when prompted:
```text
Enter target website URL:
> https://www.example.com
```

The agent will output its reasoning process, write the generated HTML to `generated/index.html`, and open it in your browser.

## Project Structure

- index.js: Main agent logic and iteration loop.
- tools/: Functional tools for scraping, file writing, and browser interaction.
- utils/: Core logic for AI communication, system instructions, and terminal logging.
- generated/: Output directory for generated website files.
