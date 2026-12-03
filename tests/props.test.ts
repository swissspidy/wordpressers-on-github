import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
	addPropsToMergeMessage,
	findProps,
	formatMergeMessage,
	isSquashMerge,
} from '../src/lib/props';

const PROPS_INTRO =
	"If you're merging code through a pull request on GitHub, copy and paste the following into the bottom of the merge commit message.";

/**
 * Renders a GitHub-style Props Bot comment block into HTML.
 *
 * @param snippet Props block lines.
 */
function propsComment( snippet: string ): string {
	return `
		<div class="markdown-body">
			<p dir="auto">${ PROPS_INTRO }</p>
			<div class="snippet-clipboard-content" data-snippet-clipboard-copy-content="${ snippet.replace( /"/g, '&quot;' ) }">
				<pre class="notranslate"><code class="notranslate">${ snippet.replace( /</g, '&lt;' ).replace( />/g, '&gt;' ) }
</code></pre>
				<div class="zeroclipboard-container">
					<button type="button">Copy</button>
				</div>
			</div>
		</div>
	`;
}

/**
 * Renders GitHub's React pull request merge box into HTML.
 *
 * @param options              Merge box options.
 * @param options.message      Initial textarea value.
 * @param options.confirmLabel Label of the confirm merge button.
 */
function reactMergeBox( {
	message = '',
	confirmLabel = 'Confirm squash and merge',
}: {
	message?: string;
	confirmLabel?: string;
} = {} ): string {
	return `
		<div data-testid="mergebox-partial">
			<div class="ConfirmMerge">
				<div data-has-label="true">
					<textarea placeholder="Add an optional extended description…">${ message }</textarea>
				</div>
			</div>
			<div>
				<button type="button">${ confirmLabel }</button>
				<button type="button">Cancel</button>
			</div>
		</div>
	`;
}

describe( 'findProps', () => {
	beforeEach( () => {
		document.body.innerHTML = '';
	} );

	it( 'extracts Co-authored-by lines from a Props Bot comment', () => {
		const snippet = [
			'Co-authored-by: swissspidy <swissspidy@git.wordpress.org>',
			'Co-authored-by: desrosj <desrosj@git.wordpress.org>',
		].join( '\n' );

		document.body.innerHTML = propsComment( snippet );

		expect( findProps( document.body ) ).toBe( snippet );
	} );

	it( 'extracts both Unlinked contributors and Co-authored-by lines', () => {
		const snippet = [
			'Unlinked contributors: octocat, ghost.',
			'',
			'Co-authored-by: swissspidy <swissspidy@git.wordpress.org>',
		].join( '\n' );

		document.body.innerHTML = propsComment( snippet );

		expect( findProps( document.body ) ).toBe( snippet );
	} );

	it( 'extracts props from Gutenberg PR meta comments alongside other sections', () => {
		const snippet =
			'Co-authored-by: swissspidy <swissspidy@git.wordpress.org>';

		document.body.innerHTML = `
			<div class="markdown-body">
				<h3>PR meta</h3>
				<h4>Core SVN</h4>
				<p>Core Committers: Use this line as a base for the props when committing in SVN:</p>
				<pre><code>Props swissspidy.</code></pre>
				<h4>Props</h4>
				<p dir="auto">${ PROPS_INTRO }</p>
				<div class="snippet-clipboard-content">
					<pre><code>${ snippet.replace( /</g, '&lt;' ).replace( />/g, '&gt;' ) }\n</code></pre>
				</div>
				<h4>Bundle size</h4>
				<p>No change.</p>
			</div>
		`;

		expect( findProps( document.body ) ).toBe( snippet );
	} );

	it( 'extracts props from a bare pre element without a clipboard wrapper', () => {
		const snippet =
			'Co-authored-by: swissspidy <swissspidy@git.wordpress.org>';

		document.body.innerHTML = `
			<p>${ PROPS_INTRO }</p>
			<pre><code>${ snippet.replace( /</g, '&lt;' ).replace( />/g, '&gt;' ) }</code></pre>
		`;

		expect( findProps( document.body ) ).toBe( snippet );
	} );

	it( 'returns the latest Props Bot block when multiple exist', () => {
		const older =
			'Co-authored-by: swissspidy <swissspidy@git.wordpress.org>';
		const newer = [
			'Co-authored-by: swissspidy <swissspidy@git.wordpress.org>',
			'Co-authored-by: desrosj <desrosj@git.wordpress.org>',
		].join( '\n' );

		document.body.innerHTML = propsComment( older ) + propsComment( newer );

		expect( findProps( document.body ) ).toBe( newer );
	} );

	it( 'ignores Props Bot text inside blockquotes', () => {
		const snippet =
			'Co-authored-by: swissspidy <swissspidy@git.wordpress.org>';

		document.body.innerHTML = `<blockquote>${ propsComment(
			snippet
		) }</blockquote>`;

		expect( findProps( document.body ) ).toBeNull();
	} );

	it( 'ignores code blocks that do not contain valid props lines', () => {
		document.body.innerHTML = propsComment( 'console.log( "hello" );' );

		expect( findProps( document.body ) ).toBeNull();
	} );

	it( 'returns null when no Props Bot comment is present', () => {
		document.body.innerHTML = '<p>Looks good to me!</p>';

		expect( findProps( document.body ) ).toBeNull();
	} );
} );

describe( 'isSquashMerge', () => {
	beforeEach( () => {
		document.body.innerHTML = '';
	} );

	it( 'detects squash and auto-merge squash in the React merge box', () => {
		document.body.innerHTML = reactMergeBox( {
			confirmLabel: 'Confirm squash and merge',
		} );
		const squashTextarea =
			document.querySelector< HTMLTextAreaElement >( 'textarea' )!;
		expect( isSquashMerge( squashTextarea ) ).toBe( true );

		document.body.innerHTML = reactMergeBox( {
			confirmLabel: 'Confirm auto-merge (squash)',
		} );
		const autoSquashTextarea =
			document.querySelector< HTMLTextAreaElement >( 'textarea' )!;
		expect( isSquashMerge( autoSquashTextarea ) ).toBe( true );
	} );

	it( 'returns false for regular merge commits in the React merge box', () => {
		document.body.innerHTML = reactMergeBox( {
			confirmLabel: 'Confirm merge',
		} );
		const textarea =
			document.querySelector< HTMLTextAreaElement >( 'textarea' )!;

		expect( isSquashMerge( textarea ) ).toBe( false );
	} );

	it( 'detects squash mode in legacy merge forms', () => {
		document.body.innerHTML = `
			<div class="js-merge-pr is-squashing">
				<form class="merge-message">
					<textarea id="merge_message_field"></textarea>
					<button type="submit" value="squash">Confirm squash and merge</button>
				</form>
			</div>
		`;
		const textarea =
			document.querySelector< HTMLTextAreaElement >( 'textarea' )!;

		expect( isSquashMerge( textarea ) ).toBe( true );
	} );
} );

describe( 'formatMergeMessage', () => {
	const props = [
		'Co-authored-by: swissspidy <swissspidy@git.wordpress.org>',
		'Co-authored-by: desrosj <desrosj@git.wordpress.org>',
	].join( '\n' );

	it( 'clears commit bullets and noreply co-authors on squash merges', () => {
		const original = [
			'* First commit',
			'',
			'* Address feedback',
			'',
			'Co-authored-by: Pascal <841956+swissspidy@users.noreply.github.com>',
		].join( '\n' );

		expect( formatMergeMessage( original, props, true ) ).toBe( props );
	} );

	it( 'preserves Signed-off-by trailers above props on squash merges', () => {
		const original = [
			'* First commit',
			'',
			'Signed-off-by: Alice <alice@example.com>',
			'signed-off-by: Alice <alice@example.com>',
			'Signed-off-by: Bob <bob@example.com>',
		].join( '\n' );

		expect( formatMergeMessage( original, props, true ) ).toBe(
			[
				'Signed-off-by: Alice <alice@example.com>',
				'Signed-off-by: Bob <bob@example.com>',
				'',
				props,
			].join( '\n' )
		);
	} );

	it( 'returns null on squash merges when the message already matches', () => {
		expect( formatMergeMessage( `${ props }\n`, props, true ) ).toBeNull();
	} );

	it( 'preserves the existing description and appends props on regular merge commits', () => {
		expect(
			formatMergeMessage( 'Fix block alignment issue', props, false )
		).toBe( `Fix block alignment issue\n\n${ props }` );
	} );

	it( 'returns props directly on regular merge commits when empty', () => {
		expect( formatMergeMessage( '   ', props, false ) ).toBe( props );
	} );

	it( 'returns null on regular merge commits when props are already included', () => {
		expect(
			formatMergeMessage(
				`Fix block alignment issue\n\n${ props }`,
				props,
				false
			)
		).toBeNull();
	} );
} );

describe( 'addPropsToMergeMessage', () => {
	const props = [
		'Unlinked contributors: octocat.',
		'',
		'Co-authored-by: swissspidy <swissspidy@git.wordpress.org>',
	].join( '\n' );

	beforeEach( () => {
		document.body.innerHTML = '';
	} );

	it( 'clears the squash textarea, inserts props, dispatches input, and supports Undo/Redo', () => {
		const original = '* Initial commit\n\n* Review fixes';
		document.body.innerHTML =
			propsComment( props ) + reactMergeBox( { message: original } );

		const textarea =
			document.querySelector< HTMLTextAreaElement >( 'textarea' )!;
		const onInput = vi.fn();
		textarea.addEventListener( 'input', onInput );

		expect( addPropsToMergeMessage( document.body ) ).toBe( true );
		expect( textarea.value ).toBe( props );
		expect( onInput ).toHaveBeenCalledTimes( 1 );

		const note = document.querySelector( '[data-wog-props-note]' );
		const button = note?.querySelector< HTMLButtonElement >( 'button' );
		expect( note?.textContent ).toContain(
			'Props added by WordPressers on GitHub.'
		);
		expect( button?.textContent ).toBe( 'Undo' );

		// Second call does not touch the textarea or duplicate the note.
		expect( addPropsToMergeMessage( document.body ) ).toBe( false );
		expect(
			document.querySelectorAll( '[data-wog-props-note]' )
		).toHaveLength( 1 );

		// Undo restores the original message.
		button?.click();
		expect( textarea.value ).toBe( original );
		expect( button?.textContent ).toBe( 'Redo' );
		expect( onInput ).toHaveBeenCalledTimes( 2 );

		// Redo re-applies the props message.
		button?.click();
		expect( textarea.value ).toBe( props );
		expect( button?.textContent ).toBe( 'Undo' );
		expect( onInput ).toHaveBeenCalledTimes( 3 );
	} );

	it( 'disables Undo without discarding edits made after insertion', () => {
		document.body.innerHTML =
			propsComment( props ) +
			reactMergeBox( { message: '* Initial commit' } );

		const textarea =
			document.querySelector< HTMLTextAreaElement >( 'textarea' )!;
		addPropsToMergeMessage( document.body );

		const button = document.querySelector< HTMLButtonElement >(
			'[data-wog-props-note] button'
		)!;

		const edited = `${ props }\n\nExtra context`;
		textarea.value = edited;
		textarea.dispatchEvent( new Event( 'input', { bubbles: true } ) );

		expect( button.disabled ).toBe( true );
		button.click();
		expect( textarea.value ).toBe( edited );
	} );

	it( 'disables Redo without discarding edits made after Undo', () => {
		const original = '* Initial commit';
		document.body.innerHTML =
			propsComment( props ) + reactMergeBox( { message: original } );

		const textarea =
			document.querySelector< HTMLTextAreaElement >( 'textarea' )!;
		addPropsToMergeMessage( document.body );

		const button = document.querySelector< HTMLButtonElement >(
			'[data-wog-props-note] button'
		)!;

		button.click();
		expect( textarea.value ).toBe( original );
		expect( button.textContent ).toBe( 'Redo' );

		const editedAfterUndo = `${ original }\n\nManual tweak`;
		textarea.value = editedAfterUndo;
		textarea.dispatchEvent( new Event( 'input', { bubbles: true } ) );

		expect( button.disabled ).toBe( true );
		button.click();
		expect( textarea.value ).toBe( editedAfterUndo );
	} );

	it( 'appends props on regular merge commits without clearing the PR title', () => {
		document.body.innerHTML =
			propsComment( props ) +
			reactMergeBox( {
				message: 'Support updated PR UI',
				confirmLabel: 'Confirm merge',
			} );

		const textarea =
			document.querySelector< HTMLTextAreaElement >( 'textarea' )!;

		expect( addPropsToMergeMessage( document.body ) ).toBe( true );
		expect( textarea.value ).toBe( `Support updated PR UI\n\n${ props }` );
	} );

	it( 'supports legacy merge_message_field textareas', () => {
		document.body.innerHTML =
			propsComment( props ) +
			`
				<div class="js-merge-pr is-squashing">
					<form class="merge-message">
						<textarea id="merge_message_field">* Old commit</textarea>
						<button type="submit" value="squash">Confirm squash and merge</button>
					</form>
				</div>
			`;

		const textarea = document.querySelector< HTMLTextAreaElement >(
			'#merge_message_field'
		)!;

		expect( addPropsToMergeMessage( document.body ) ).toBe( true );
		expect( textarea.value ).toBe( props );
	} );

	it( 'ignores commit suggestion textareas outside the merge box', () => {
		document.body.innerHTML =
			propsComment( props ) +
			`
				<div class="review-comment">
					<textarea placeholder="Add an optional extended description…">Apply suggestion</textarea>
				</div>
			`;

		const textarea =
			document.querySelector< HTMLTextAreaElement >( 'textarea' )!;

		expect( addPropsToMergeMessage( document.body ) ).toBe( false );
		expect( textarea.value ).toBe( 'Apply suggestion' );
	} );

	it( 'leaves the merge textarea untouched when no Props Bot comment is present', () => {
		document.body.innerHTML = reactMergeBox( {
			message: '* Commit 1\n\n* Commit 2',
		} );

		const textarea =
			document.querySelector< HTMLTextAreaElement >( 'textarea' )!;

		expect( addPropsToMergeMessage( document.body ) ).toBe( false );
		expect( textarea.value ).toBe( '* Commit 1\n\n* Commit 2' );
		expect( document.querySelector( '[data-wog-props-note]' ) ).toBeNull();
	} );

	it( 'populates the textarea once Props Bot loads later if the user has not edited it', () => {
		document.body.innerHTML = reactMergeBox( { message: '* Commit 1' } );

		const textarea =
			document.querySelector< HTMLTextAreaElement >( 'textarea' )!;

		expect( addPropsToMergeMessage( document.body ) ).toBe( false );

		const commentContainer = document.createElement( 'div' );
		commentContainer.innerHTML = propsComment( props );
		document.body.prepend( commentContainer );

		expect( addPropsToMergeMessage( document.body ) ).toBe( true );
		expect( textarea.value ).toBe( props );
	} );
} );
