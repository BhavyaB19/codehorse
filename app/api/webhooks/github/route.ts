import { NextResponse, NextRequest } from "next/server";

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const event = req.headers.get("x-github-event");
        console.log(`Received Github events: ${event}`);
        
        if (event === "ping") {
            return NextResponse.json({message: "pong"}, {status: 200});
        }
        // TODO: Handle other GitHub webhook events like push, pull_request, etc.
        
        return NextResponse.json({message: "Event processed"}, {status: 200});
    } catch (error) {
        console.error("Error processing GitHub webhook:", error);
        return NextResponse.json({message: "Internal Server Error"}, {status: 500});
    }
}