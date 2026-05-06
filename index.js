import * as readline from 'readline/promises';
import { createAIClient, chatWithAI } from './utils/aiClient.js';
import { SYSTEM_PROMPT } from './utils/systemPrompt.js';
import { logStart, logThink, logTool, logObserve, logOutput, logError, logInfo, logValidate } from './utils/logger.js';
import { createFolder } from './tools/createFolder.js';
import { writeFile } from './tools/writeFile.js';
import { openBrowser } from './tools/openBrowser.js';
import { fetchWebsiteContent } from './tools/fetchWebsiteContent.js';

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

const tools = {
    createFolder,
    writeFile,
    openBrowser,
    fetchWebsiteContent
};

function extractJson(text) {
    if (!text) throw new Error("Empty response");

    let cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    
    cleaned = cleaned.replace(/```json/gi, '');
    cleaned = cleaned.replace(/```/g, '');
    cleaned = cleaned.trim();

 
    const firstBrace = cleaned.indexOf('{');
    if (firstBrace === -1) {
        throw new Error("No JSON object '{' found in response");
    }

    let braceCount = 0;
    let lastBrace = -1;
    for (let i = firstBrace; i < cleaned.length; i++) {
        if (cleaned[i] === '{') braceCount++;
        else if (cleaned[i] === '}') {
            braceCount--;
            if (braceCount === 0) {
                lastBrace = i;
                break;
            }
        }
    }
    
    if (lastBrace === -1) {
        lastBrace = cleaned.lastIndexOf('}');
    }
    
    if (lastBrace === -1 || lastBrace < firstBrace) {
        throw new Error("No closing brace '}' found in response");
    }
    
    let jsonString = cleaned.substring(firstBrace, lastBrace + 1);
    
    try {
        return JSON.parse(jsonString);
    } catch (e) {
        try {
            const sanitized = jsonString.replace(/[\x00-\x1F]/g, (match) => {
                if (match === '\n') return '\\n';
                if (match === '\r') return '\\r';
                if (match === '\t') return '\\t';
                if (match === '\b') return '\\b';
                if (match === '\f') return '\\f';
                return '';
            });
            return JSON.parse(sanitized);
        } catch(err2) {
            throw new Error(`Invalid JSON format: ${e.message}`);
        }
    }
}

function extractHtmlContent(rawHtml) {
    if (!rawHtml) return '';
    let cleaned = rawHtml.replace(/```html/gi, '').replace(/```/g, '').trim();

    const startIndex = cleaned.toLowerCase().indexOf('<!doctype html>');
    if (startIndex !== -1) {
        cleaned = cleaned.substring(startIndex);
    }

    let endIndex = cleaned.toLowerCase().lastIndexOf('</html>');
    if (endIndex !== -1) {
        cleaned = cleaned.substring(0, endIndex + 7);
    } else {
        const bodyEnd = cleaned.toLowerCase().lastIndexOf('</body>');
        if (bodyEnd === -1) {
            cleaned += '\n</body>\n</html>';
        } else {
            cleaned += '\n</html>';
        }
    }

    const lower = cleaned.toLowerCase();
    if (lower.includes('<style') && !lower.includes('</style>')) {
        cleaned = cleaned.replace(/<\/body>/i, '</style>\n</body>');
    }
    if (lower.includes('<script') && !lower.includes('</script>')) {
        cleaned = cleaned.replace(/<\/body>/i, '</script>\n</body>');
    }

    return cleaned;
}

function validateGeneratedHtml(html) {
    const results = {
        isValid: true,
        reasons: [],
        doctype: false,
        html: false,
        head: false,
        body: false,
        tailwind: false,
        style: false,
        script: false,
        sections: 0,
        nav: false,
        footer: false
    };

    if (!html) {
        results.isValid = false;
        results.reasons.push('Empty HTML content');
        return results;
    }

    if (html.length < 3000) {
        results.isValid = false;
        results.reasons.push(`HTML too short (${html.length} chars). Must be at least 3000 chars.`);
    }

    const lower = html.toLowerCase();
    
    if (!lower.includes('<!doctype html')) { results.isValid = false; results.reasons.push('Missing <!DOCTYPE html>'); } else results.doctype = true;
    if (!lower.includes('<html')) { results.isValid = false; results.reasons.push('Missing <html> tag'); } else results.html = true;
    if (!lower.includes('<head')) { results.isValid = false; results.reasons.push('Missing <head> tag'); } else results.head = true;
    if (!lower.includes('<body')) { results.isValid = false; results.reasons.push('Missing <body> tag'); } else results.body = true;
    if (!lower.includes('</body>')) { results.isValid = false; results.reasons.push('Missing </body> tag'); }
    if (!lower.includes('</html>')) { results.isValid = false; results.reasons.push('Missing </html> tag'); }
    if (!lower.includes('tailwindcss')) { results.isValid = false; results.reasons.push('Missing Tailwind CDN'); } else results.tailwind = true;
    if (!lower.includes('<style')) { results.isValid = false; results.reasons.push('Missing <style> tag'); } else results.style = true;
    if (!lower.includes('<script')) { results.isValid = false; results.reasons.push('Missing <script> tag'); } else results.script = true;
    if (!lower.includes('<meta name="viewport"')) { results.isValid = false; results.reasons.push('Missing viewport meta tag'); }

    if (lower.includes('@apply')) { results.isValid = false; results.reasons.push('Contains INVALID Tailwind @apply syntax inside style tags.'); }
    if (lower.includes('lorem ipsum')) { results.isValid = false; results.reasons.push('Contains placeholder text: Lorem ipsum'); }
    if (lower.includes('add content here')) { results.isValid = false; results.reasons.push('Contains placeholder text: Add content here'); }

    results.sections = (lower.match(/<section/g) || []).length;
    results.nav = lower.includes('<nav');
    results.footer = lower.includes('<footer');

    if (results.sections < 3) {
        results.isValid = false;
        results.reasons.push(`Found ${results.sections} sections, but require at least 3 sections.`);
    }
    if (!results.nav) {
        results.isValid = false;
        results.reasons.push('Missing <nav> structure');
    }
    if (!results.footer) {
        results.isValid = false;
        results.reasons.push('Missing <footer> structure');
    }

    return results;
}

function formatHTML(html) {
    return html.replace(/>(<[^/])/g, '>\n$1');
}

async function callAPIWithRetry(client, messages, maxRetries = 2) {
    for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
        try {
            return await chatWithAI(client, SYSTEM_PROMPT, messages);
        } catch (err) {
            const isRateLimit = err.status === 429 || (err.message && err.message.includes('429'));
            if (isRateLimit) {
                logError(`\n[WARNING] API Rate Limit (429) hit (Attempt ${attempt}/${maxRetries + 1}).`);
            } else {
                logError(`API Error (Attempt ${attempt}/${maxRetries + 1}): ${err.message}`);
            }

            if (attempt > maxRetries) {
                throw new Error('Max API retries reached. Try again in a few seconds or check your GEMINI_API_KEY.');
            }
            
            const delay = isRateLimit ? 10000 * Math.pow(2, attempt - 1) : 3000 * attempt;
            logInfo(`Waiting ${delay / 1000}s before retrying...`);
            await new Promise(r => setTimeout(r, delay));
        }
    }
}

async function main() {
    logInfo('   AI Website Frontend Generator Agent  ');

    let client;
    try {
        client = createAIClient();
    } catch (error) {
        logError(error.message);
        process.exit(1);
    }

    const userInput = await rl.question('\nEnter target website URL:\n> ');

    if (!userInput || !userInput.trim()) {
        console.log('No URL entered. Exiting.');
        rl.close();
        process.exit(0);
    }

    let isFinished = false;
    let iterationCount = 0;
    let htmlRetryCount = 0;
    const executedTools = new Set();
    const messages = [
        { role: 'user', parts: [{ text: userInput }] }
    ];

    while (!isFinished) {
        iterationCount++;
        if (iterationCount > 20) {
            logError('Max iterations reached. Stopping to prevent infinite loop.');
            break;
        }

        if (messages.length > 14) {
            const head = [messages[0]];
            
            const scrapeObserve = messages.find(m => m.role === 'user' && m.parts[0].text.includes('"layoutHints":'));
            
            const tail = messages.slice(-2);
            
            messages.length = 0;
            messages.push(...head);
            if (scrapeObserve && !tail.includes(scrapeObserve)) {
                messages.push(scrapeObserve);
            }
            messages.push(...tail);
        }

        let parsed = null;
        let jsonRetryCount = 0;
        let rawResponse = '';

        while (jsonRetryCount <= 1 && !parsed) {
            try {
                rawResponse = await callAPIWithRetry(client, messages);
            } catch (error) {
                logError(error.message);
                break;
            }

            try {
                parsed = extractJson(rawResponse);
            } catch (err) {
                logError(`JSON Parse Error: ${err.message}`);
                console.log(`\n[DEBUG] Raw Response (Full):\n${rawResponse}\n`);
                
                jsonRetryCount++;
                if (jsonRetryCount <= 1) {
                    logInfo(`Retrying JSON generation (Attempt ${jsonRetryCount})...`);
                    messages.push({ role: 'model', parts: [{ text: rawResponse }] });
                    messages.push({ 
                        role: 'user', 
                        parts: [{ text: 'Previous response was invalid JSON. Return ONLY valid JSON.' }]
                    });
                } else {
                    logError('Max JSON retries reached. Stopping safely.');
                    isFinished = true;
                }
            }
        }

        if (!parsed || isFinished) {
            break;
        }

        let savedParsed = parsed;
        if (parsed.step === 'TOOL' && parsed.tool_name === 'writeFile' && parsed.content?.length > 500) {
            savedParsed = JSON.parse(JSON.stringify(parsed));
            savedParsed.content = '[System: The HTML content was successfully generated and written to disk. It is omitted here to save tokens.]';
        }
        messages.push({ role: 'model', parts: [{ text: JSON.stringify(savedParsed) }] });

        const { step, content, tool_name, tool_args } = parsed;

        switch (step) {
            case 'START':
                logStart(content);
                messages.push({ role: 'user', parts: [{ text: 'Next.' }] });
                break;

            case 'THINK':
                logThink(content);
                messages.push({ role: 'user', parts: [{ text: 'Next.' }] });
                break;

            case 'TOOL': {
                if (tool_name === 'writeFile') {
                    executedTools.delete('writeFile');
                }
                if (executedTools.has(tool_name)) {
                    logError(`Duplicate tool call blocked: ${tool_name}`);
                    messages.push({ role: 'user', parts: [{ text: `OBSERVE ERROR: You already ran ${tool_name}. Do not run it again. Move to the next logical step.` }] });
                    break;
                }

                if (tool_name === 'writeFile') {
                    let rawHtml = '';
                    if (content && content.toLowerCase().includes('<html')) {
                        rawHtml = content;
                    } else if (tool_args?.content && tool_args.content.toLowerCase().includes('<html')) {
                        rawHtml = tool_args.content;
                    }
                    if (!rawHtml) {
                        htmlRetryCount++;
                        executedTools.delete('writeFile');
                        messages.push({
                            role: 'user',
                            parts: [{ text: 'OBSERVE ERROR: No HTML found in your response. You must place the complete HTML string in the root content field of your JSON. Retry the writeFile tool now.' }]
                        });
                        continue;
                    }

                    let html = extractHtmlContent(rawHtml);
                    
                    console.log(`\n[DEBUG] HTML LENGTH: ${html.length}`);
                    console.log(`[DEBUG] HTML PREVIEW:`);
                    console.log(html.slice(0, 300));

                    const validation = validateGeneratedHtml(html);
                    
                    console.log(`\n[VALIDATE]\nDOCTYPE: ${validation.doctype ? 'yes' : 'no'}\nHTML tag: ${validation.html ? 'yes' : 'no'}\nHEAD tag: ${validation.head ? 'yes' : 'no'}\nBODY tag: ${validation.body ? 'yes' : 'no'}\nTailwind CDN: ${validation.tailwind ? 'yes' : 'no'}\nStyle tag: ${validation.style ? 'yes' : 'no'}\nScript tag: ${validation.script ? 'yes' : 'no'}\nSections detected: ${validation.sections}\nNavbar detected: ${validation.nav ? 'yes' : 'no'}\nFooter detected: ${validation.footer ? 'yes' : 'no'}`);

                    if (!validation.isValid) {
                        htmlRetryCount++;
                        logError(`[VALIDATE ERROR]\n${validation.reasons.join('\n')}`);
                        
                        if (htmlRetryCount <= 3) {
                            logInfo(`Retrying HTML generation (Attempt ${htmlRetryCount}/3). Please wait...`);
                            executedTools.delete('writeFile');
                            messages.push({
                                role: 'user',
                                parts: [{ text: `OBSERVE ERROR: Generated HTML failed STRICT validation for the following reasons:\n- ${validation.reasons.join('\n- ')}\n\nIMPORTANT: You must fix all of these issues and rewrite the COMPLETE generated/index.html file with high production quality. Do NOT use @apply. Do NOT output incomplete HTML.` }]
                            });
                            continue;
                        } else {
                            logError('Max HTML retries reached. Generation failed.');
                            messages.push({
                                role: 'user',
                                parts: [{ text: 'OBSERVE ERROR: Max HTML validation retries reached. Stop the execution and output failure.' }]
                            });
                            continue;
                        }
                    } else {
                        htmlRetryCount = 0;
                        executedTools.delete('writeFile');
                        executedTools.add('writeFile');
                        if (tool_args) tool_args.content = formatHTML(html);
                    }
                }

                executedTools.add(tool_name);
                
                if (tool_name === 'writeFile') {
                    const writeArgs = {
                        filePath: tool_args?.filePath || 'generated/index.html',
                        content: tool_args?.content || ''
                    };
                    logTool(tool_name, writeArgs);
                    const result = await tools['writeFile'](writeArgs);
                    logObserve(result);
                    messages.push({ role: 'user', parts: [{ text: `OBSERVE: ${result}` }] });
                    executedTools.add(tool_name);
                } else {
                    const logArgs = tool_args ? { ...tool_args } : {};
                    logTool(tool_name, logArgs);

                    if (tools[tool_name]) {
                        const result = await tools[tool_name](tool_args || {});
                        logObserve(result);
                        messages.push({ role: 'user', parts: [{ text: `OBSERVE: ${result}` }] });
                    } else {
                        const err = `Tool '${tool_name}' not found.`;
                        logError(err);
                        messages.push({ role: 'user', parts: [{ text: `OBSERVE ERROR: ${err}` }] });
                    }
                }
                break;
            }

            case 'VALIDATE':
                logValidate(content);
                messages.push({ role: 'user', parts: [{ text: 'Next.' }] });
                break;

            case 'OUTPUT':
                logOutput(content || 'Task completed successfully.');
                isFinished = true;
                break;

            default:
                logError(`Unknown step: ${step}. Treating as THINK.`);
                logThink(content || '');
                messages.push({ role: 'user', parts: [{ text: 'Next.' }] });
                break;
        }
    }

    rl.close();
    process.exit(0);
}

main();
