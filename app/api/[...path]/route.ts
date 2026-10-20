import {NextRequest} from 'next/server';
import {api} from '@/lib/server';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(req:NextRequest,ctx:{params:Promise<{path:string[]}>}){return api(req,(await ctx.params).path);}
export async function POST(req:NextRequest,ctx:{params:Promise<{path:string[]}>}){return api(req,(await ctx.params).path);}
