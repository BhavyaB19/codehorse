"use server";
import { fetchUserContributions, generateGithubToken } from "@/module/github/lib/github";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import prisma from "@/lib/db";
import { Octokit } from "octokit";

export const getDashboardStats = async () => {
    try {
        const session = await auth.api.getSession({
            headers: await headers()
        });
        if (!session) {
            throw new Error("Unauthorized");
        }

        const githubToken = await generateGithubToken();
        const octokit = new Octokit({ auth: githubToken });

        // Get users github username
        const {data: user} = await octokit.rest.users.getAuthenticated();

        // Fetch total no of repos from db
        const repos = await prisma.repository.findMany({ where: { userId: session.user.id } });
        const totalRepos = repos.length;

        const calendar = await fetchUserContributions(user.login, githubToken);
        const totalCommits = calendar?.totalContributions || 0;

        // Count prs from db or github
        const {data: prs} = await octokit.rest.search.issuesAndPullRequests({
            q: `author:${user.login} type:pr`,
            per_page: 1
        });
        const totalPRs = prs.total_count;

        // Count ai reviews from db
        const repoIds = repos.map((repo: any) => repo.id);
        const totalAIReviews = await prisma.review.count({ 
            where: { 
                repositoryId: {     
                    in: repoIds
                },
            }
        });

        return { totalRepos, totalCommits, totalPRs, totalAIReviews };
    } catch (error) {
        console.error("Error fetching dashboard stats:", error);
        return { totalRepos: 0, totalCommits: 0, totalPRs: 0, totalAIReviews: 0}
    }
}

export const getMonthlyActivity = async () => {
    try {
        const session = await auth.api.getSession({
            headers: await headers()
        });
        if (!session) {
            throw new Error("Unauthorized");
        }
        const githubToken = await generateGithubToken();
        const octokit = new Octokit({ auth: githubToken });

        // Get users github username
        const {data: user} = await octokit.rest.users.getAuthenticated();

        const calendar = await fetchUserContributions(user.login, githubToken);
        if (!calendar) {
            return []
        }

        const monthlyData: {
            [key: string]: {commits: number; prs: number; reviews: number}
        } = {}

        const monthNames = [
            "January", "February", "March", "April", "May", "June",
            "July", "August", "September", "October", "November", "December"
        ];

        //Initialize last 6 months
        const now = new Date();
        for (let i = 5; i >= 0; i--) {
            const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
            const monthKey = monthNames[date.getMonth()]
            monthlyData[monthKey] = { commits: 0, prs: 0, reviews: 0 };
        }

        calendar.weeks.forEach((week: any) => {
            week.contributionDays.forEach((day: any) => {
                const date = new Date(day.date);
                const monthKey = monthNames[date.getMonth()];
                if (monthlyData[monthKey]) {
                    monthlyData[monthKey].commits += day.contributionCount;
                }
            })
        })
    
        // Fetch reviews from db for last 6 months and aggregate
        const sixMonthsAgo = new Date()
        sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

        // TODO: Review's real data
        const generateSampleReviews = () => {
            const sampleReviews = []
            const now = new Date();

            // Generate random reviews over the last 6 months
            for (let i = 0; i < 50; i++) {
                const randomDaysAgo = Math.floor(Math.random() * 180); //Random day in last 6 months
                const reviewDate = new Date(now);
                reviewDate.setDate(reviewDate.getDate() - randomDaysAgo);
                sampleReviews.push({ createdAt: reviewDate });
            }
            return sampleReviews;
        }
        const reviews = generateSampleReviews();

        reviews.forEach((review) => {
            const monthKey = monthNames[review.createdAt.getMonth()];
            if (monthlyData[monthKey]) {
                monthlyData[monthKey].reviews += 1;
            }
        })

        const {data: prs} = await octokit.rest.search.issuesAndPullRequests({
            q: `author:${user.login} type:pr created:>=${sixMonthsAgo.toISOString().split('T')[0]}`,
            per_page: 100,
        })

        prs.items.forEach((pr:any) => {
            const date = new Date(pr.created_at);
            const monthKey = monthNames[date.getMonth()];
            if (monthlyData[monthKey]) {
                monthlyData[monthKey].prs += 1;
            }
        })

        return Object.keys(monthlyData).map((name) => ({
            name,
            ...monthlyData[name]
        }))
        

    } catch (error) {
        console.error("Error fetching monthly activity:", error);
        return []
    }
}

export const getContributionStats = async () => {
    try {
        const session = await auth.api.getSession({
            headers: await headers()
        }); 
        if (!session) {
            throw new Error("Unauthorized");
        }

        const githubToken = await generateGithubToken();
        const octokit = new Octokit({ auth: githubToken });

        const {data: user} = await octokit.rest.users.getAuthenticated();
        const username = user.login;
        const calendar = await fetchUserContributions(user.login, githubToken);
        if (!calendar) {
            return null
        }

        const contributions = calendar.weeks.flatMap((week: any) =>
            week.contributionDays.map((day: any) => ({
                date: day.date,
                count: day.contributionCount,
                color: day.color,
                level: Math.min(4, Math.floor(day.contributionCount / 3)) // Convert to levels 0-4 
            }))
        );
        return {
            contributions, totalContributions: calendar.totalContributions
        }
        
    } catch (error) {
        console.error("Error fetching contribution stats:", error);
        return null
    }
}