import {getChatGPTUser,chatGPTSignInPath,chatGPTSignOutPath} from '@/app/chatgpt-auth';
import {json} from '@/lib/server/store';
export async function GET(req:Request){
 const returnTo=new URL(req.url).searchParams.get('return_to')||'/';
 let user=await getChatGPTUser();
 if(!user&&import.meta.env.DEV)user={userId:'preview-owner',displayName:'预览用户',email:'preview@example.invalid',fullName:'预览用户'};
 return json({authenticated:!!user,displayName:user?.displayName??null,initials:user?.displayName.trim().slice(0,2).toUpperCase()??'',signInUrl:chatGPTSignInPath(returnTo),signOutUrl:user?chatGPTSignOutPath('/'):null});
}
