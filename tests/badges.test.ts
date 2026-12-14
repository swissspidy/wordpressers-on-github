import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addBadges, findGitHubLogins } from '../src/lib/badges';
import type { WordPressProfile } from '../src/lib/types';
import { deferred, PROFILE, renderContext, userElement } from './helpers';

const context = () => renderContext( { swissspidy: PROFILE } );

const badgesIn = ( root: ParentNode ) =>
	root.querySelectorAll( `a[href="${ PROFILE.profile }"]` );

describe( 'findGitHubLogins', () => {
	beforeEach( () => {
		document.body.innerHTML = '';
	} );

	it( 'groups every mention of a login', () => {
		document.body.append(
			userElement( 'swissspidy' ),
			userElement( 'swissspidy', 'span' ),
			userElement( 'octocat' )
		);

		const logins = findGitHubLogins( document.body );

		expect( [ ...logins.keys() ] ).toEqual( [ 'swissspidy', 'octocat' ] );
		expect( logins.get( 'swissspidy' ) ).toHaveLength( 2 );
	} );

	it( 'skips elements without a username', () => {
		const empty = userElement( 'swissspidy' );
		empty.textContent = '   ';
		document.body.append( empty );

		expect( findGitHubLogins( document.body ).size ).toBe( 0 );
	} );

	it( 'skips elements without a hovercard URL', () => {
		const element = userElement( 'swissspidy' );
		delete element.dataset.hovercardUrl;
		document.body.append( element );

		expect( findGitHubLogins( document.body ).size ).toBe( 0 );
	} );

	it( 'skips hovercard URLs for anything other than a user', () => {
		const element = userElement( 'swissspidy' );
		element.dataset.hovercardUrl = '/orgs/WordPress/hovercard';
		document.body.append( element );

		expect( findGitHubLogins( document.body ).size ).toBe( 0 );
	} );

	it( 'finds a login on the searched element itself', () => {
		// A mutation can add the user reference itself, not just a container.
		const element = userElement( 'swissspidy' );
		document.body.append( element );

		expect( [ ...findGitHubLogins( element ).keys() ] ).toEqual( [
			'swissspidy',
		] );
	} );

	it( 'keeps the query string out of the login', () => {
		const element = userElement( 'swissspidy' );
		element.dataset.hovercardUrl =
			'/users/swissspidy/hovercard?subject_type=issue';
		document.body.append( element );

		expect( [ ...findGitHubLogins( document.body ).keys() ] ).toEqual( [
			'swissspidy',
		] );
	} );

	it( 'finds a login on an author filter link in the pull requests list', () => {
		document.body.innerHTML = `
			<div class="container__W45oI6 description__mZjLFE">
				<span><span>#86968</span></span>
				<span data-testid="timestamp-container">
					<span class="timestampSeparator__CQkME0" aria-hidden="true">·</span>
					<a
						class="filterLink__OXCGsP Link__H3GvIl"
						data-testid="author-filter-link"
						aria-label="Filter by author swissspidy"
						href="/WordPress/gutenberg/pulls?q=sort%3Aupdated-desc+is%3Apr+state%3Aopen+author%3Aswissspidy+"
					><img src="https://github.com/swissspidy.png?size=28">swissspidy</a>
				</span>
			</div>
		`;

		expect( [ ...findGitHubLogins( document.body ).keys() ] ).toEqual( [
			'swissspidy',
		] );
	} );

	it( 'falls back to text content for author filter buttons and attributed authors', () => {
		document.body.innerHTML = `
			<button type="button" data-testid="author-filter-link">
				<span>Filter by author </span>swissspidy
			</button>
			<a data-testid="attributed-author-filter-link" href="/WordPress/gutenberg/pulls">
				octocat
			</a>
		`;

		expect( [ ...findGitHubLogins( document.body ).keys() ] ).toEqual( [
			'swissspidy',
			'octocat',
		] );
	} );

	it( 'finds a login on an author filter button identified by aria-label on the issues dashboard', () => {
		document.body.innerHTML = `
			<button type="button" aria-label="Filter by author">Author</button>
			<div class="container__W45oI6 compact__A9b6qM leftMetadata__OFjcrw">
				<span class="leftMetadataText__CcnfDx">
					<button
						type="button"
						class="filterLink__ywNfwR"
						aria-label="Filter by repository wp-cli/search-replace-command"
						data-telemetry-action="dashboard.issue_list.filter_repository"
					>wp-cli/search-replace-command</button>
				</span>
				<span class="leftMetadataText__CcnfDx">
					<button
						type="button"
						class="filterLink__ywNfwR Link__H3GvIl"
						aria-label="Filter by author swissspidy"
						data-telemetry-action="dashboard.issue_list.filter_author"
					><img src="https://github.com/swissspidy.png?size=28">swissspidy</button>
				</span>
			</div>
		`;

		expect( [ ...findGitHubLogins( document.body ).keys() ] ).toEqual( [
			'swissspidy',
		] );
	} );

	it( 'skips author filter links for bots', () => {
		document.body.innerHTML = `
			<a
				data-testid="author-filter-link"
				href="/WordPress/gutenberg/pulls?q=is%3Apr+state%3Aopen+author%3Adependabot%5Bbot%5D"
			>dependabot[bot]</a>
			<a
				data-testid="author-filter-link"
				href="/WordPress/gutenberg/pulls?q=is%3Apr+state%3Aopen+author%3Aapp%2Fdependabot"
			>dependabot</a>
			<button
				type="button"
				aria-label="Filter by author dependabot[bot]"
				data-telemetry-action="dashboard.issue_list.filter_author"
			>dependabot[bot]</button>
			<button
				type="button"
				aria-label="Filter by author app/dependabot"
				data-telemetry-action="dashboard.issue_list.filter_author"
			>dependabot</button>
			<a
				aria-label="Filter by author dependabot"
				href="/wp-cli/search-replace-command/issues?q=author%3Aapp%2Fdependabot"
			>dependabot</a>
		`;

		expect( findGitHubLogins( document.body ).size ).toBe( 0 );
	} );
} );

describe( 'addBadges', () => {
	beforeEach( () => {
		document.body.innerHTML = '';
	} );

	it( 'links a WordPress.org profile next to a username', async () => {
		document.body.append( userElement( 'swissspidy' ) );

		await addBadges( context(), document.body );

		const badge = badgesIn( document.body )[ 0 ];
		expect( badge ).toBeTruthy();
		expect( badge?.getAttribute( 'aria-label' ) ).toBe( PROFILE.slug );
		expect( badge?.querySelector( 'svg' )?.getAttribute( 'fill' ) ).toBe(
			'currentColor'
		);
	} );

	it( 'places the badge after a link or button, and inside anything else', async () => {
		const link = userElement( 'swissspidy' );
		const button = document.createElement( 'button' );
		button.dataset.testid = 'author-filter-link';
		button.textContent = 'swissspidy';
		const span = userElement( 'swissspidy', 'span' );
		document.body.append( link, button, span );

		await addBadges( context(), document.body );

		expect( link.nextElementSibling ).toBe(
			badgesIn( document.body )[ 0 ]
		);
		expect( button.nextElementSibling ).toBe(
			badgesIn( document.body )[ 1 ]
		);
		expect( span.querySelector( 'a' ) ).toBe( badgesIn( span )[ 0 ] );
	} );

	it( 'leaves users without a WordPress.org profile alone', async () => {
		document.body.append( userElement( 'octocat' ) );

		await addBadges( context(), document.body );

		expect( document.body.querySelectorAll( 'a[href]' ) ).toHaveLength( 0 );
	} );

	it( 'looks each login up once, however often it appears', async () => {
		document.body.append(
			userElement( 'swissspidy' ),
			userElement( 'swissspidy' )
		);
		const rendering = context();

		await addBadges( rendering, document.body );

		expect( rendering.lookupProfile ).toHaveBeenCalledTimes( 1 );
		expect( badgesIn( document.body ) ).toHaveLength( 2 );
	} );

	it( 'badges an element that is itself a user reference', async () => {
		const element = userElement( 'swissspidy', 'span' );
		document.body.append( element );

		await addBadges( context(), element );

		expect( badgesIn( element ) ).toHaveLength( 1 );
	} );

	it( 'does not badge the same element twice', async () => {
		document.body.append( userElement( 'swissspidy' ) );

		await addBadges( context(), document.body );
		await addBadges( context(), document.body );

		expect( badgesIn( document.body ) ).toHaveLength( 1 );
	} );

	it( 'refreshes the badge when an element changes author', async () => {
		const link = userElement( 'swissspidy' );
		const span = userElement( 'swissspidy', 'span' );
		document.body.append( link, span );

		await addBadges( context(), document.body );
		expect( badgesIn( document.body ) ).toHaveLength( 2 );

		link.dataset.hovercardUrl = '/users/octocat/hovercard';
		link.textContent = 'octocat';
		span.dataset.hovercardUrl = '/users/octocat/hovercard';
		span.textContent = 'octocat';

		await addBadges( context(), link );
		await addBadges( context(), span );

		expect( badgesIn( document.body ) ).toHaveLength( 0 );
	} );

	it( 'removes the badge when an aria-label author filter button stops referencing a user', async () => {
		const button = document.createElement( 'button' );
		button.type = 'button';
		button.setAttribute( 'aria-label', 'Filter by author swissspidy' );
		button.textContent = 'swissspidy';
		document.body.append( button );

		await addBadges( context(), document.body );
		expect( badgesIn( document.body ) ).toHaveLength( 1 );

		// Simulate another extension inserting its own badge between the button and ours.
		const otherBadge = document.createElement( 'a' );
		button.insertAdjacentElement( 'afterend', otherBadge );

		button.setAttribute(
			'aria-label',
			'Filter by repository wp-cli/wp-cli'
		);
		button.textContent = 'wp-cli/wp-cli';
		await addBadges( context(), button );

		expect( badgesIn( document.body ) ).toHaveLength( 0 );
	} );

	it( 'skips adding a badge if the author changes while lookup is pending', async () => {
		const element = userElement( 'swissspidy' );
		document.body.append( element );
		const lookup = deferred< WordPressProfile | null >();
		const rendering = {
			lookupProfile: vi.fn( () => lookup.promise ),
		};

		const pending = addBadges( rendering, document.body );
		element.dataset.hovercardUrl = '/users/octocat/hovercard';
		element.textContent = 'octocat';

		lookup.resolve( PROFILE );
		await pending;

		expect( badgesIn( document.body ) ).toHaveLength( 0 );
	} );
} );
