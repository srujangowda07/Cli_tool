import chalk from 'chalk';

function sanitize(text) {
    if (typeof text !== 'string') return text;
    return text.replace(/[\r\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
}

export function logStart(message = 'Agent started') {
    console.log(chalk.blue.bold(`\n[START] `) + chalk.blue(sanitize(message)));
}

export function logThink(message) {
    console.log(chalk.magenta.bold(`\n[THINK]\n`) + chalk.gray(sanitize(message)));
}

export function logTool(toolName, args) {
    if (toolName === 'writeFile') {
        console.log(chalk.green.bold(`\n[WRITE] `) + chalk.green(sanitize(args.filePath)));
        if (args.content) {
            const kbSize = (args.content.length / 1024).toFixed(1);
            const sectionCount = (args.content.match(/<section/gi) || []).length;
            const hasNavbar = args.content.includes('<nav') ? 'yes' : 'no';
            const hasFooter = args.content.includes('<footer') ? 'yes' : 'no';
            
            let jsFeatures = [];
            if (args.content.includes('scroll')) jsFeatures.push('smooth scroll');
            if (args.content.includes('toggle') || args.content.includes('mobile-menu')) jsFeatures.push('mobile menu');
            if (args.content.includes('reveal') || args.content.includes('fade')) jsFeatures.push('reveal animations');
            const jsSummary = jsFeatures.length > 0 ? jsFeatures.join(', ') : 'none detected';
            
            console.log(chalk.dim(`Size: ${kbSize} KB\nSections: ${sectionCount}\nJS: ${jsSummary}\nNavbar: ${hasNavbar}\nFooter: ${hasFooter}`));
        }
    } else if (toolName === 'openBrowser') {
        console.log(chalk.blueBright.bold(`\n[OPEN] `) + chalk.blueBright(args.filePath));
    } else {
        console.log(chalk.yellow.bold(`\n[TOOL] `) + chalk.yellow(`Executing: ${toolName}`));
        console.log(chalk.dim(sanitize(JSON.stringify(args, null, 2))));
    }
}

export function logValidate(message) {
    console.log(chalk.yellowBright.bold(`\n[VALIDATE] `) + chalk.yellowBright(sanitize(message)));
}

export function logObserve(message) {
    if (typeof message === 'string' && message.trim().startsWith('{')) {
        try {
            const obj = JSON.parse(message);
            console.log(chalk.cyan.bold(`\n[OBSERVE] `));
            console.log(chalk.cyan(sanitize(JSON.stringify(obj, null, 2))));
            return;
        } catch (e) {
        }
    }
    
    const displayMessage = message.length > 5000 ? message.substring(0, 5000) + '... [truncated]' : message;
    console.log(chalk.cyan.bold(`\n[OBSERVE] `) + chalk.cyan(sanitize(displayMessage)));
}

export function logOutput(message) {
    console.log(chalk.green.bold(`\n[OUTPUT] `) + chalk.green(sanitize(message || 'Task completed.')));
}

export function logError(message) {
    console.log(chalk.red.bold(`\n[ERROR] `) + chalk.red(sanitize(message)));
}

export function logInfo(message) {
    console.log(chalk.white(sanitize(message)));
}
