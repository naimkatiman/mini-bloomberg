// A phone on the same Wi-Fi shows the computer's lists: said in the header, and in full above the watchlist.
import { useStore } from '../store';

export const FROM_COMPUTER = "Your computer's watchlist, holdings and alerts, refreshed every minute. Change them on the computer.";

export function FromComputer() {
  return useStore((s) => s.remote) ? <span className="from-chip" title={FROM_COMPUTER}>FROM YOUR COMPUTER</span> : null;
}
