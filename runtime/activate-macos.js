/* Existing-process activation only, with executable + PID + launch-date verification. */
ObjC.import('Foundation');ObjC.import('AppKit');
function run(){
 const input=$.NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile;
 if(Number(input.length)>8192)throw Error('Input limit');
 const request=JSON.parse(ObjC.unwrap($.NSString.alloc.initWithDataEncoding(input,$.NSUTF8StringEncoding)));
 if(typeof request.executable!=='string'||request.executable[0]!=='/')throw Error('Invalid executable');
 const canonical=url=>url?ObjC.unwrap(url.URLByResolvingSymlinksInPath.path):null;
 const all=$.NSWorkspace.sharedWorkspace.runningApplications,found=[];
 for(let i=0;i<Number(all.count);i++){const app=all.objectAtIndex(i);if(canonical(app.executableURL)===request.executable&&!app.isTerminated)found.push(app);}
 if(found.length!==1)return JSON.stringify({result:found.length?'ambiguous':'missing'});
 const app=found[0],pid=Number(app.processIdentifier),date=app.launchDate;
 if(!date)return JSON.stringify({result:'not-active'});
 const started=Number(date.timeIntervalSince1970);
 const same=()=>!app.isTerminated&&Number(app.processIdentifier)===pid&&app.launchDate&&Number(app.launchDate.timeIntervalSince1970)===started&&canonical(app.executableURL)===request.executable;
 if(!same())return JSON.stringify({result:'not-active'});
 if(app.isActive)return JSON.stringify({result:'already-active'});
 app.activateWithOptions($.NSApplicationActivateIgnoringOtherApps);
 $.NSThread.sleepForTimeInterval(0.15);
 return JSON.stringify({result:same()&&app.isActive?'activated':'not-active'});
}
