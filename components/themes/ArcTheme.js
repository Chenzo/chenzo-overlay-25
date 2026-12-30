// import ArcWonkyFrame from './ArcWonkyFrame';
// import styles from './ArcTheme.module.scss';

import RaiderToken from '../RaiderToken';

export default function ArcTheme({ tokens, onTokenDone }) {
  // Logo temporarily disabled while sizing/placement gets finalized — uncomment to bring back.
  // return (
  //   <div className={styles.logoWrapper}>
  //     <ArcWonkyFrame>
  //       <img src='https://www.chenzorama.com/images/overlay/fd-logo.png' alt='' className={styles.logo} />
  //     </ArcWonkyFrame>
  //   </div>
  // );
  return tokens.map((id) => <RaiderToken key={id} onDone={() => onTokenDone(id)} />);
}
