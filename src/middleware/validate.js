import { HttpError } from '../utils/http-error.js';
export const validate=(schema,target='body')=>(req,res,next)=>{const p=schema.safeParse(req[target]);if(!p.success)return next(new HttpError(400,'Ошибка валидации',p.error.issues.map(i=>({field:i.path.join('.'),message:i.message}))));req[target]=p.data;next()};
