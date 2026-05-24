declare var EpubeApp: class;
declare var localforage: LocalForage;
declare var createHyphenator: function;

declare var hyphenationPatternsEnUs: any;
declare var hyphenationPatternsRu: any;

declare interface HTMLElement { checked: boolean }
declare interface Event { deltaY: int, deltaX: int }
declare interface Node { data: string }

export type SwipeState = {
   active: boolean,
   startX: number,
	startY: number,
	startTime: number,
	direction: 'left'|'right'|null
}

export type SwipeConfig = {
   minDistance: number,
   velocityThreshold: number,
   verticalDistanceThreshold: number
}
