// SPDX-License-Identifier: GPL-3.0-only
// Primary workspace identity is independent of the existing detail route.
// Choosing a layout does not imply a hardware operation.
export function dawLayoutFor(workspace,route){
 if(!['patterns','song'].includes(workspace))throw Error('Invalid primary workspace');
 if(['patterns','song'].includes(route))return {workspace:route,pane:'workspace'};
 if(route==='files')return {workspace,pane:'projects'};
 if(['roll','drums','sound','mix','locks','locks-unavailable'].includes(route))return {workspace,pane:'detail'};
 throw Error('Invalid Remote route');
}
