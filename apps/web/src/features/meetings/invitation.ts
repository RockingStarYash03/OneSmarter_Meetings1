const idPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
export function invitationUrl(id:string,origin=location.origin){
 if(!idPattern.test(id))throw Error("Invalid meeting code.");
 return origin+"/__demo?meeting="+encodeURIComponent(id);
}
/** Accept only a bare meeting code or same-origin invitation. Never navigate to user text. */
export function parseInvitation(input:string,origin=location.origin){
 const value=input.trim();
 if(idPattern.test(value))return value;
 let url:URL;try{url=new URL(value);}catch{throw Error("Paste a valid meeting invitation or meeting code.");}
 if(url.origin!==origin||url.pathname!=="/__demo"||url.username||url.password)throw Error("Use an invitation from this OneSmarter workspace.");
 const id=url.searchParams.get("meeting");
 if(!id||!idPattern.test(id))throw Error("This invitation does not contain a valid meeting code.");
 return id;
}
export async function shareInvitation(id:string,title:string){
 const url=invitationUrl(id);
 if(typeof navigator.share==="function"){
  try{await navigator.share({title,text:"Join my OneSmarter Connect meeting",url});return "Invitation shared.";}catch(e){if(e instanceof DOMException&&e.name==="AbortError")return "";}
 }
 await navigator.clipboard.writeText(url);return "Invitation copied.";
}
