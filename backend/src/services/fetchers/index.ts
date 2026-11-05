import { PlatformFetcher } from "../../types/fetcher-types";
import { leetCodeFetcher } from "./leetcode";
import { codeforcesFetcher } from "./codeforces";
import { hackerRankFetcher } from "./hackerrank";
import { codeChefFetcher } from "./codechef";
import { atCoderFetcher } from "./atcoder";
import { geeksforGeeksFetcher } from "./geeksforgeeks";
import { gitHubFetcher } from "./github";
import { tophFetcher } from "./toph";

export const fetchers: Record<string, PlatformFetcher> = {
  leetcode: leetCodeFetcher,
  codeforces: codeforcesFetcher,
  hackerrank: hackerRankFetcher,
  codechef: codeChefFetcher,
  atcoder: atCoderFetcher,
  geeksforgeeks: geeksforGeeksFetcher,
  github: gitHubFetcher,
  toph: tophFetcher,
};

export function getFetcher(platform: string): PlatformFetcher | undefined {
  return fetchers[platform];
}

export function getAllFetchers(): PlatformFetcher[] {
  return Object.values(fetchers);
}