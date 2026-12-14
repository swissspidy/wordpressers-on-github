import { addBadges, isTrackedUserElement } from './lib/badges';
import { sendMessage } from './lib/browser';
import type { RenderContext } from './lib/elements';
import { addPropsToMergeMessage } from './lib/props';
import type { GetUserMessage, WordPressProfile } from './lib/types';
import { addVcard } from './lib/vcard';

const context: RenderContext = {
	async lookupProfile( githubUsername ) {
		const message: GetUserMessage = {
			type: 'getUser',
			githubUsername,
		};

		try {
			return await sendMessage< WordPressProfile | null >( message );
		} catch {
			// The background script may not be reachable yet. Skipping a
			// badge is better than letting the whole pass fail.
			return null;
		}
	},
};

/**
 * Adds badges within the given roots, plus the profile link on user pages and
 * Props Bot attribution in open merge commit forms.
 *
 * The vcard and merge commit box are always looked for in the whole document,
 * because the elements they depend on can arrive in separate mutations.
 *
 * @param roots Elements to search for user references.
 */
async function render( roots: ParentNode[] ): Promise< void > {
	addPropsToMergeMessage( document.documentElement );
	await Promise.all( roots.map( ( root ) => addBadges( context, root ) ) );
	await addVcard( context, document.documentElement );
}

function init(): void {
	const observer = new MutationObserver( ( mutations ) => {
		const roots: ParentNode[] = [];

		for ( const mutation of mutations ) {
			if (
				mutation.type === 'attributes' &&
				mutation.target instanceof Element &&
				isTrackedUserElement( mutation.target )
			) {
				roots.push( mutation.target );
			}

			for ( const node of mutation.addedNodes ) {
				if ( node instanceof HTMLElement && node.dataset.wogBadge ) {
					continue;
				}

				if ( node.nodeType === Node.ELEMENT_NODE ) {
					roots.push( node as Element );
				}
			}
		}

		if ( roots.length > 0 ) {
			void render( roots );
		}
	} );

	observer.observe( document.documentElement, {
		attributeFilter: [
			'aria-label',
			'data-hovercard-url',
			'data-testid',
			'href',
		],
		childList: true,
		subtree: true,
	} );

	void render( [ document.documentElement ] );
}

if ( document.readyState === 'complete' ) {
	init();
} else {
	window.addEventListener( 'load', init );
}
