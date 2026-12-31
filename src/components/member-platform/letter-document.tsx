import lockupImage from "@/assets/ngabo-mma-lockup.jpg";
import agencyLogo from "@/assets/mindset-media-logo.jpg";
import {
  letterDateLabel,
  letterOrg,
  letterSignatureFor,
  letterSigners,
  type LetterFields,
} from "@/lib/letters";
import "./letters.css";

// The letter as it will be printed or emailed: branded letterhead, the letter
// itself, a signature block and the organisation's contact footer.
export function LetterDocument({ letter }: { letter: LetterFields }) {
  const signers = letterSigners(letter.signers);
  return (
    <article className="ng-letter-sheet" aria-label="Letter preview">
      <header className="ng-letter-head">
        <img src={lockupImage} alt={letterOrg.name} className="ng-letter-logo" />
        <p className="ng-letter-tagline">{letterOrg.tagline}</p>
      </header>

      <div className="ng-letter-body">
        <p className="ng-letter-date">{letterDateLabel(letter.letter_date)}</p>
        {letter.recipient && <p className="ng-letter-recipient">{letter.recipient}</p>}
        {letter.subject && <h3 className="ng-letter-subject">{letter.subject}</h3>}
        {letter.body ? (
          <div className="ng-letter-content" dangerouslySetInnerHTML={{ __html: letter.body }} />
        ) : (
          <p className="ng-letter-hint">The letter text appears here as you write it.</p>
        )}
        {letter.closing && <p className="ng-letter-closing">{letter.closing}</p>}
        {signers.length > 0 && (
          <div className="ng-letter-signatures">
            {signers.map((name) => {
              const signature = letterSignatureFor(letter, name);
              return (
                <div className="ng-letter-signature" key={name}>
                  <span className="ng-letter-signature-space">
                    {signature?.mode === "draw" ? (
                      <img
                        className="ng-letter-signature-image"
                        src={signature.value}
                        alt={`Signature of ${name}`}
                      />
                    ) : signature?.mode === "type" ? (
                      <span
                        className="ng-letter-signature-script"
                        style={signature.color ? { color: signature.color } : undefined}
                      >
                        {signature.value}
                      </span>
                    ) : null}
                  </span>
                  <span className="ng-letter-signature-name">{name}</span>
                </div>
              );
            })}
          </div>
        )}
        {letter.signer_role && <p className="ng-letter-role">{letter.signer_role}</p>}
      </div>

      <footer className="ng-letter-foot">
        <img src={agencyLogo} alt={letterOrg.agency} className="ng-letter-foot-logo" />
        <div className="ng-letter-foot-text">
          <p className="ng-letter-foot-org">
            {letterOrg.shortName} | {letterOrg.agency}
          </p>
          <p>Uganda contact: {letterOrg.address}</p>
          <p>
            Tel: {letterOrg.phone} · WhatsApp: {letterOrg.whatsapp}
          </p>
          <p>
            {letterOrg.email} · {letterOrg.emailAlt} · {letterOrg.website}
          </p>
          <p className="ng-letter-foot-tagline">{letterOrg.tagline}</p>
        </div>
      </footer>
    </article>
  );
}
