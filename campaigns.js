/**
 * DEMO DATA — explicitly labelled.
 * This data is only rendered when the user enables Demo Mode from the dashboard.
 * It is never shown as the user's own business data.
 */

export const DEMO_CAMPAIGNS = [
  {
    id: 'demo-summer',
    name: 'Summer Collection Launch',
    status: 'active',
    phase: 'In Production',
    budget: 125000,
    spent: 48200,
    channels: ['Instagram', 'Facebook', 'Email', 'Google'],
    kpis: { impressions: 284000, clicks: 18240, conversions: 1247, revenue: 389000, roas: 8.07, ctr: 6.42 },
    coverGradient: 'from-rose-900 via-pink-900 to-violet-900',
    accentColor: '#f43f5e',
    brief: 'Demo: Launch a summer collection targeting millennial customers.',
    agents: ['nova', 'rex', 'sage', 'leo'],
  },
  {
    id: 'demo-loyalty',
    name: 'Loyalty Rewards Q3',
    status: 'pending',
    phase: 'Awaiting Approval',
    budget: 80000,
    spent: 0,
    channels: ['Email', 'SMS'],
    kpis: { impressions: 0, clicks: 0, conversions: 0, revenue: 0, roas: 0, ctr: 0 },
    coverGradient: 'from-amber-900 via-orange-900 to-red-900',
    accentColor: '#f59e0b',
    brief: 'Demo: Re-engage existing customers with loyalty rewards.',
    agents: ['zara', 'kai', 'sage'],
  },
];

export const DEMO_MONTHLY_REVENUE = [
  { month: 'Jan', revenue: 182000, adSpend: 21000, orders: 342 },
  { month: 'Feb', revenue: 214000, adSpend: 24000, orders: 398 },
  { month: 'Mar', revenue: 278000, adSpend: 32000, orders: 521 },
  { month: 'Apr', revenue: 246000, adSpend: 29000, orders: 461 },
  { month: 'May', revenue: 312000, adSpend: 38000, orders: 584 },
  { month: 'Jun', revenue: 389000, adSpend: 48200, orders: 731 },
  { month: 'Jul', revenue: 421000, adSpend: 52000, orders: 789 },
];

export const DEMO_CHANNEL_PERFORMANCE = [
  { channel: 'Instagram', spend: 18000, revenue: 142000, roas: 7.89, ctr: 6.8 },
  { channel: 'Facebook', spend: 12000, revenue: 91000, roas: 7.58, ctr: 5.2 },
  { channel: 'Google', spend: 11000, revenue: 113000, roas: 10.27, ctr: 4.1 },
  { channel: 'Email', spend: 4200, revenue: 84000, roas: 20.0, ctr: 24.3 },
  { channel: 'Pinterest', spend: 3000, revenue: 21000, roas: 7.0, ctr: 3.9 },
];

export const DEMO_ASSETS = [
  { id: 'da1', type: 'image', title: 'Hero Banner', campaign: 'Summer Collection Launch', channel: 'Instagram', status: 'approved', gradient: 'from-rose-800 via-pink-700 to-violet-800', dimensions: '1080×1080', createdBy: 'nova' },
  { id: 'da2', type: 'image', title: 'Product Carousel', campaign: 'Summer Collection Launch', channel: 'Facebook', status: 'approved', gradient: 'from-violet-800 via-purple-700 to-indigo-800', dimensions: '1200×628', createdBy: 'nova' },
  { id: 'da3', type: 'copy', title: 'Email Subject Lines ×5', campaign: 'Summer Collection Launch', channel: 'Email', status: 'pending', gradient: 'from-cyan-800 via-blue-700 to-indigo-800', dimensions: 'Text', createdBy: 'sage' },
];

export const DEMO_SCHEDULE_EVENTS = [
  { id: 'de1', date: '2024-07-01', title: 'Campaign Launch', type: 'launch', channel: 'All', agentId: 'zara' },
  { id: 'de2', date: '2024-07-05', title: 'Email Blast — Segment A', type: 'email', channel: 'Email', agentId: 'sage' },
  { id: 'de3', date: '2024-07-10', title: 'Performance Review', type: 'review', channel: 'Internal', agentId: 'aria' },
  { id: 'de4', date: '2024-07-15', title: 'Google Ads Optimisation', type: 'optimize', channel: 'Google', agentId: 'rex' },
  { id: 'de5', date: '2024-07-22', title: 'Creative Refresh A/B Test', type: 'test', channel: 'Instagram', agentId: 'nova' },
];

export const DEMO_APPROVAL_QUEUE = [
  { id: 'dap1', title: 'Facebook Ad Set B (Demo)', type: 'Ad Creative', submittedBy: 'Rex', submittedAt: '2 hours ago', priority: 'high', description: 'Demo: New carousel ad targeting lookalike audiences.', budget: 18000, agentId: 'rex' },
  { id: 'dap2', title: 'Email Subject Lines (Demo)', type: 'Copy', submittedBy: 'Sage', submittedAt: '1 day ago', priority: 'low', description: 'Demo: Five subject line variations ranked by predicted open rate.', budget: 0, agentId: 'sage' },
];
