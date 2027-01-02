# Contrôle de batterie en magasin

Ouvrir **Santé de la batterie** depuis le diagnostic de la manette ou déplier cette rubrique dans **Rapport SAV (PDF)**. Pour une mesure effectuée à part, utiliser **Rapport SAV sans connexion** et renseigner le modèle et le numéro de série.

## Lecture automatique

| Manette ou connexion | Relevés disponibles |
| --- | --- |
| DualSense et Edge en USB | Charge approximative, état de charge et, selon le micrologiciel, dernière tension lue, compteurs de charges et erreurs de charge enregistrées |
| DualShock 4 et PS VR2 Sense | Charge et état transmis par la manette |
| DualShock 3 et SIXAXIS en USB direct | Niveau par paliers ou indication de charge. En cours de charge, la manette peut transmettre uniquement « En charge ». |
| Xbox ou PS3 via le pilote PC | Le mode Gamepad ne fournit pas de relevé de batterie. Utiliser une mesure externe pour un pack rechargeable ou choisir **Piles ou sans batterie**. |

Une batterie chargée à 100 % peut avoir perdu de la capacité. Les compteurs de charges ne correspondent pas à un nombre de cycles équivalents complets. Ils peuvent concerner plusieurs batteries successives. Un historique d’erreurs invite à contrôler la manette, le câble et la charge avant de conclure. Les données absentes ne sont pas assimilées à zéro.

## Comparer deux mesures

- **Capacité mesurée en mAh**. Saisir la capacité utile mesurée au testeur et la capacité nominale du même pack. Le rapport affiche le rapport de ces deux valeurs en pourcentage. Par exemple, 1 200 mAh sur 1 500 mAh donnent une capacité conservée de 80 %. La consommation mesurée à la prise USB pendant la recharge inclut aussi le fonctionnement de la manette et les pertes.
- **Comparaison d’autonomie**. Saisir la durée observée puis la durée de référence en minutes. Utiliser deux essais complets sur le même modèle avec un usage et des réglages comparables. Le résultat décrit la durée relative, sans déduire une capacité en mAh.
- **Données de la manette**. Choisir ce mode en l’absence de mesure externe. L’usure reste indéterminée.

Une mesure partielle ou incohérente doit être corrigée ou retirée avant l’export. Le choix de la méthode efface les valeurs précédentes et réinitialise l’avis du vendeur.

## Décision et rapport

Un défaut de batterie apparaît dans la liste des fonctions en défaut uniquement si le vendeur sélectionne **Défaut**. Le PDF sépare la charge du moment et le bilan de batterie. Enregistrer le PDF avant de déconnecter la manette ou de changer de dossier. Les données d’évaluation ne sont pas conservées entre deux dossiers.

## Vérification

Exécuter `node --test tests/*.test.js` et `npm run build:prod`. Les relevés réutilisent les lectures existantes. La correspondance PS3 suit le pilote Linux [hid-sony.c](https://github.com/torvalds/linux/blob/master/drivers/hid/hid-sony.c) avec un décalage d’un octet puisque WebHID isole l’identifiant du rapport.
