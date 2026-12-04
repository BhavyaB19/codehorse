import { reviewPullRequest } from "@/module/ai/actions";
import { NextResponse, NextRequest } from "next/server";

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const event = req.headers.get("x-github-event");
        console.log(`Received Github events: ${event}`);
        
        if (event === "ping") {
            return NextResponse.json({message: "pong"}, {status: 200});
        }
        if (event === "pull_request") {
            const action = body.action;
            const repo = body.repository.full_name;
            const prNumber = body.number;

            const [owner, repoName] = repo.split("/");

            if (action === "opened" || action === "synchronize") {
                try {
                    await reviewPullRequest(owner, repoName, prNumber);
                    console.log(`Review requested for ${repo} #${prNumber}`);
                } catch (error) {
                    console.error(`Error requesting review for ${repo} #${prNumber}: ${error}`);
                }
            }
        }
        // TODO: Handle other GitHub webhook events like push, pull_request, etc.
        
        return NextResponse.json({message: "Event processed"}, {status: 200});
    } catch (error) {
        console.error("Error processing GitHub webhook:", error);
        return NextResponse.json({message: "Internal Server Error"}, {status: 500});
    }
}