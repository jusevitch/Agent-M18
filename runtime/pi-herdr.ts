import {installReporting, osc} from './pi-state.mjs';

// Explicitly loaded per Pi process with -e. Nothing is installed globally.
export default function(pi) {
  if(process.env.HERDR_M18_REPORT!=='1' || !process.stdout.isTTY)return;
  installReporting(pi,state=>process.stdout.write(osc(state)));
}
