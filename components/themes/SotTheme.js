import Header from '../Header';
import Sunks from '../Sunks';
import Footer from '../Footer';
import AncientCoin from '../AncientCoin';

export default function SotTheme({
  alignment,
  showBartender,
  sunkShipArray,
  setCurrentAudio,
  showCoin,
  onCoinHidden,
  followers,
  subs,
  showingSubs,
  isChatting,
  chatMessage,
}) {
  return (
    <>
      {showBartender && <Header alignment={alignment} />}
      <Sunks sunkShipArray={sunkShipArray} />
      {showBartender && (
        <Footer
          followers={followers}
          subs={subs}
          showingSubs={showingSubs}
          isChatting={isChatting}
          chatMessage={chatMessage}
        />
      )}
      <AncientCoin showCoin={showCoin} onCoinHidden={onCoinHidden} />
    </>
  );
}
