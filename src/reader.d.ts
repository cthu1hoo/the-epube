declare var EpubeApp: any;
declare var localforage: LocalForage;
declare var createHyphenator: any;

declare var hyphenationPatternsEnUs: any;
declare var hyphenationPatternsRu: any;

declare interface HTMLElement { checked: boolean }
declare interface Event { deltaY: number, deltaX: number }
declare interface Node { data: string }

interface NetworkError extends Error {
  responseText?: string; // optional
}

declare type SwipeState = {
   active: boolean,
   startX: number,
	startY: number,
	startTime: number,
	direction: 'left'|'right'|null
}

declare type SwipeConfig = {
   minDistance: number,
   velocityThreshold: number,
   verticalDistanceThreshold: number
}
