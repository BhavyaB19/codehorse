"use client"
import React from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts"
import { GitCommit, GitPullRequest, MessageSquare, GitBranch } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { getDashboardStats, getMonthlyActivity } from '@/module/dashboard/actions/user'
import ContributionGraph from '@/module/dashboard/components/contribution-graph'
import { Spinner } from '@/components/ui/spinner'

const MainPage = () => {
	const {data: stats, isLoading} = useQuery({
		queryKey: ['dashboard-stats'],
		queryFn: async() => await getDashboardStats(),
		refetchOnWindowFocus: false
	})

	const {data: monthlyActivity, isLoading: isLoadingActivity} = useQuery({
		queryKey: ['monthly-activity'],
		queryFn: async() => await getMonthlyActivity(),
		refetchOnWindowFocus: false
	})

	return (
		<div className='space-y-6'>
			<div>
				<h1 className='text-3xl font-bold tracking-tight'>
					Dashboard
				</h1>
				<p className='text-xs font-medium mt-2'>
					Overview of your coding activity and AI reviews
				</p>
			</div>
			
			<div className='grid gap-4 md:grid-cols-4'>
				{/* Total Repositories */}
				<Card>
					<CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
						<CardTitle className='text-sm font-medium'>Total Repositories</CardTitle>
						<GitBranch className='h-4 w-4 text-muted-foreground'/>
					</CardHeader>
					<CardContent>
						<div className='text-2xl font-bold'>
							{isLoading ? '...' : stats?.totalRepos || 0}
						</div>
						<p className='text-xs text-muted-foreground'>
							Connected repositories
						</p>
					</CardContent>
				</Card>

				{/* Total Commits */}
				<Card>
					<CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
						<CardTitle className='text-sm font-medium'>Total Commits</CardTitle>
						<GitCommit className='h-4 w-4 text-muted-foreground'/>
					</CardHeader>
					<CardContent>
						<div className='text-2xl font-bold'>
							{isLoading ? '...' : stats?.totalCommits || 0}
						</div>
						<p className='text-xs text-muted-foreground'>
							In the last year
						</p>
					</CardContent>
				</Card>

				{/* Total PRs */}
				<Card>
					<CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
						<CardTitle className='text-sm font-medium'>Pull Requests</CardTitle>
						<GitPullRequest className='h-4 w-4 text-muted-foreground'/>
					</CardHeader>
					<CardContent>
						<div className='text-2xl font-bold'>
							{isLoading ? '...' : stats?.totalPRs || 0}
						</div>
						<p className='text-xs text-muted-foreground'>
							All time
						</p>
					</CardContent>
				</Card>

				{/* Total AI Reviews */}
				<Card>
					<CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
						<CardTitle className='text-sm font-medium'>AI Reviews</CardTitle>
						<MessageSquare className='h-4 w-4 text-muted-foreground'/>
					</CardHeader>
					<CardContent>
						<div className='text-2xl font-bold'>
							{isLoading ? '...' : stats?.totalAIReviews || 0}
						</div>
						<p className='text-xs text-muted-foreground'>
							Generated reviews
						</p>
					</CardContent>
				</Card>
			</div>

			<Card>
				<CardHeader>
					<CardTitle>Contribution Activity</CardTitle>
					<CardDescription>Visualizing your coding frequency over the last year	</CardDescription>
				</CardHeader>
				<CardContent>
					<ContributionGraph/> 
				</CardContent>
			</Card>

			<div className='grid gap-4 md:grid-cols-2'>
				<Card className='col-span-2'>
					<CardHeader>
						<CardTitle>
							Activity Overview
						</CardTitle>
						<CardDescription>
							Monthly breakdown of commits, pull requests, and AI reviews
						</CardDescription>
					</CardHeader>
					<CardContent>
						{isLoadingActivity ? (
							<div className='h-80 w-full flex items-center justify-center'>
								<Spinner/>
							</div>
						) : (
							<div className='h-80 w-full'>
								<ResponsiveContainer width="100%" height="100%">
									<BarChart
									data={monthlyActivity || []}>
										<CartesianGrid strokeDasharray="3 3" />
										<XAxis dataKey="name" />
										<YAxis />
										<Tooltip contentStyle={{ backgroundColor: 'var(--background)', borderColor: 'var(--border)'}} itemStyle={{color: 'var(--foreground)'}}/>
										<Legend />
										<Bar dataKey="commits" fill="#34D399" name="Commits" />
										<Bar dataKey="prs" fill="#60A5FA" name="Pull Requests" />
										<Bar dataKey="aiReviews" fill="#FBBF24" name="AI Reviews" />
									</BarChart>
								</ResponsiveContainer>
							</div>
						)}
					</CardContent>
				</Card>
			</div>
		</div>
	)
}

export default MainPage
