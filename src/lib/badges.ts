import {
	clearVisited,
	createLogo,
	isVisited,
	markVisited,
	type RenderContext,
} from './elements';
import type { WordPressProfile } from './types';

/** Matches the hovercard URLs GitHub puts on elements referencing a user. */
const HOVERCARD_URL = /^\/users\/([^/]+)\/hovercard/;

/** Matches the `author:<login>` qualifier in pull request filter URLs. */
const AUTHOR_FILTER_QUERY = /(?:^|\s)author:(\S+)/i;

/** Matches the `Filter by author <login>` label on issue and pull request filter controls. */
const AUTHOR_FILTER_LABEL = /^Filter by author\s+(\S+)$/i;

/** Matches a valid GitHub username. */
const GITHUB_USERNAME = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;

/** Selects the elements GitHub marks as referencing a user. */
const USER_SELECTOR = [
	'[data-hovercard-type="user"]',
	'[data-testid="author-filter-link"]',
	'[data-testid="attributed-author-filter-link"]',
	'a[aria-label^="Filter by author "]',
	'button[aria-label^="Filter by author "]',
].join( ', ' );

/** Tracks injected badges per user element so cleanup stays accurate across sibling mutations. */
const badgesByTarget = new WeakMap< HTMLElement, HTMLElement >();

/**
 * Extracts the raw `author:<value>` qualifier from an element's `href` query.
 *
 * @param element Element referencing an author filter.
 */
function extractAuthorFilterQuery( element: HTMLElement ): string | undefined {
	const href = element.getAttribute( 'href' );

	if ( ! href ) {
		return undefined;
	}

	let query: string | null = null;

	try {
		query = new URL( href, 'https://github.com' ).searchParams.get( 'q' );
	} catch {
		// Ignore malformed href values and fall back to aria-label or text.
	}

	return query?.match( AUTHOR_FILTER_QUERY )?.[ 1 ];
}

/**
 * Extracts the raw author name from a `Filter by author <login>` aria-label.
 *
 * @param element Element referencing an author filter.
 */
function extractAuthorFilterLabel( element: HTMLElement ): string | undefined {
	return element
		.getAttribute( 'aria-label' )
		?.trim()
		.match( AUTHOR_FILTER_LABEL )?.[ 1 ];
}

/**
 * Extracts a GitHub username from a `data-testid` author filter link or button.
 *
 * @param element     Author filter element.
 * @param textContent Trimmed visible text of the element.
 */
function getAuthorFilterLogin(
	element: HTMLElement,
	textContent: string
): string | undefined {
	const candidate =
		extractAuthorFilterQuery( element ) ??
		extractAuthorFilterLabel( element );

	if ( candidate !== undefined ) {
		return GITHUB_USERNAME.test( candidate ) ? candidate : undefined;
	}

	const text = textContent.replace( /^Filter by author\s+/i, '' ).trim();

	return text && GITHUB_USERNAME.test( text ) ? text : undefined;
}

/**
 * Extracts a GitHub username from an element referencing a user.
 *
 * @param element Element matched by `USER_SELECTOR`.
 */
function getLogin( element: HTMLElement ): string | undefined {
	const textContent = element.textContent?.trim();

	if ( ! textContent ) {
		return undefined;
	}

	if ( element.dataset.hovercardUrl ) {
		return element.dataset.hovercardUrl
			.match( HOVERCARD_URL )?.[ 1 ]
			?.trim();
	}

	if (
		element.dataset.testid === 'author-filter-link' ||
		element.dataset.testid === 'attributed-author-filter-link'
	) {
		return getAuthorFilterLogin( element, textContent );
	}

	if ( element.tagName === 'A' || element.tagName === 'BUTTON' ) {
		const labelAuthor = extractAuthorFilterLabel( element );

		if ( labelAuthor !== undefined ) {
			const candidate =
				extractAuthorFilterQuery( element ) ?? labelAuthor;

			return GITHUB_USERNAME.test( candidate ) ? candidate : undefined;
		}
	}

	return undefined;
}

/**
 * Returns whether an element matches a user selector or holds an injected badge.
 *
 * @param element Element to inspect.
 */
export function isTrackedUserElement( element: Element ): boolean {
	return (
		element instanceof HTMLElement &&
		( element.matches( USER_SELECTOR ) || badgesByTarget.has( element ) )
	);
}

/**
 * Removes an existing badge from an element and clears its visited marker.
 *
 * @param element Element referencing the user.
 */
function removeBadge( element: HTMLElement ): void {
	badgesByTarget.get( element )?.remove();
	badgesByTarget.delete( element );
	clearVisited( element );
}

/**
 * Collects the elements that reference a GitHub user, grouped by login so that
 * each login only needs a single lookup.
 *
 * @param root Element to search, itself included.
 */
export function findGitHubLogins(
	root: ParentNode
): Map< string, HTMLElement[] > {
	const logins = new Map< string, HTMLElement[] >();
	const cards: HTMLElement[] = [];

	// A mutation can add or update an element that *is* a user reference
	// rather than one containing them, which `querySelectorAll` on its own
	// would miss.
	if ( root instanceof HTMLElement && isTrackedUserElement( root ) ) {
		cards.push( root );
	}

	cards.push( ...root.querySelectorAll< HTMLElement >( USER_SELECTOR ) );

	for ( const card of cards ) {
		const login = getLogin( card );

		if ( isVisited( card ) ) {
			if ( login && isVisited( card, login ) ) {
				continue;
			}

			removeBadge( card );
		}

		if ( ! login ) {
			continue;
		}

		const elements = logins.get( login );

		if ( elements ) {
			elements.push( card );
		} else {
			logins.set( login, [ card ] );
		}
	}

	return logins;
}

/**
 * Adds a WordPress logo linking to the given profile to a single element.
 *
 * @param profile Profile to link to.
 * @param element Element referencing the user.
 */
export function addBadge(
	profile: WordPressProfile,
	element: HTMLElement
): void {
	if ( isVisited( element ) ) {
		return;
	}

	const profileLink = document.createElement( 'a' );
	profileLink.dataset.wogBadge = 'true';
	profileLink.target = '_blank';
	profileLink.setAttribute( 'href', profile.profile );
	profileLink.classList.add( 'tooltipped', 'tooltipped-s' );
	profileLink.setAttribute( 'aria-label', profile.slug );
	profileLink.style.paddingLeft = '2px';
	// Follow the surrounding text rather than the link colour, so the mark
	// stays legible in both of GitHub's themes.
	profileLink.style.color = 'inherit';

	const logo = createLogo( 12 );
	logo.style.verticalAlign = 'middle';
	profileLink.appendChild( logo );

	if ( ! element.checkVisibility || element.checkVisibility() ) {
		if ( element.tagName === 'A' || element.tagName === 'BUTTON' ) {
			// Sit inside the link's own padding so the logo stays visually
			// attached to the username instead of drifting away from it.
			profileLink.style.paddingRight = window
				.getComputedStyle( element, null )
				.getPropertyValue( 'padding-right' );

			if ( profileLink.style.paddingRight !== '0px' ) {
				profileLink.style.paddingLeft = '0px';
			}

			if ( element.insertAdjacentElement( 'afterend', profileLink ) ) {
				badgesByTarget.set( element, profileLink );
			}
		} else {
			element.appendChild( profileLink );
			badgesByTarget.set( element, profileLink );
		}
	}

	markVisited( element, getLogin( element ) );
}

/**
 * Looks up every GitHub user an element references and adds a WordPress logo
 * next to each mention of a user who has a profile.
 *
 * @param context Rendering context.
 * @param root    Element to search, itself included.
 */
export async function addBadges(
	context: RenderContext,
	root: ParentNode
): Promise< void > {
	const logins = findGitHubLogins( root );

	await Promise.all(
		[ ...logins ].map( async ( [ login, elements ] ) => {
			const profile = await context.lookupProfile( login );

			if ( ! profile?.profile ) {
				return;
			}

			for ( const element of elements ) {
				if ( getLogin( element ) !== login ) {
					continue;
				}

				addBadge( profile, element );
			}
		} )
	);
}
