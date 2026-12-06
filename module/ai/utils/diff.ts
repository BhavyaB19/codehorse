// Files that add noise (or tokens) to a review without anything worth reviewing.
const IGNORED_PATTERNS: RegExp[] = [
    /(^|\/)package-lock\.json$/,
    /(^|\/)yarn\.lock$/,
    /(^|\/)pnpm-lock\.yaml$/,
    /(^|\/)bun\.lockb?$/,
    /\.min\.(js|css)$/,
    /\.map$/,
    /(^|\/)(dist|build|out|\.next|node_modules|coverage)\//,
    /\.(png|jpe?g|gif|webp|ico|svg|woff2?|ttf|eot|pdf|zip)$/i,
];

// Rough cap so huge PRs don't blow up the prompt (~15k tokens of diff).
const MAX_DIFF_CHARS = 60_000;

export const isIgnoredPath = (path: string): boolean =>
    IGNORED_PATTERNS.some(p => p.test(path));

export interface ChangedFile {
    path: string;
    // Only the added lines ("+" side), used to search for related code.
    addedCode: string;
}

export interface FilteredDiff {
    diff: string;
    files: ChangedFile[];
    skippedFiles: string[];
    truncatedFiles: string[];
}

const extractAddedCode = (fileDiff: string): string =>
    fileDiff
        .split("\n")
        .filter(l => l.startsWith("+") && !l.startsWith("+++"))
        .map(l => l.slice(1))
        .join("\n");

// Prefix each added/context line with its line number in the NEW file
// (e.g. "L42 +const x = 1;") so the model can cite accurate file:line refs.
// Removed lines get "    " since they don't exist in the new file.
export const annotateLineNumbers = (fileDiff: string): string => {
    let newLine = 0;
    let inHunk = false;
    return fileDiff.split("\n").map(line => {
        const hunk = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
        if (hunk) {
            newLine = parseInt(hunk[1], 10);
            inHunk = true;
            return line;
        }
        if (!inHunk || line.startsWith("\\")) return line;
        if (line.startsWith("-")) return `      ${line}`;
        if (line.startsWith("+") || line.startsWith(" ")) {
            return `L${String(newLine++).padEnd(4)} ${line}`;
        }
        return line;
    }).join("\n");
}

export const filterDiff =(rawDiff: string, maxChars: number = MAX_DIFF_CHARS): FilteredDiff => {
    // Split into per-file chunks, each starting with "diff --git a/... b/..."
    const chunks = rawDiff.split(/(?=^diff --git )/m).filter(c => c.trim());

    const skippedFiles: string[] = [];
    const truncatedFiles: string[] = [];
    const kept: string[] = [];
    const files: ChangedFile[] = [];
    let total = 0;

    for (const chunk of chunks) {
        const path = chunk.match(/^diff --git a\/.+? b\/(.+)$/m)?.[1] ?? "unknown";
        const isBinary = /^Binary files .* differ$/m.test(chunk);

        if (isBinary || isIgnoredPath(path)) {
            skippedFiles.push(path);
            continue;
        }
        if (total + chunk.length > maxChars) {
            truncatedFiles.push(path);
            continue;
        }
        kept.push(annotateLineNumbers(chunk));
        files.push({ path, addedCode: extractAddedCode(chunk) });
        total += chunk.length;
    }

    return { diff: kept.join(""), files, skippedFiles, truncatedFiles };
}
